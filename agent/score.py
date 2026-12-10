"""Score the benchmark transcripts, print Markdown tables and write agent/results.json.

    python3 agent/score.py

Round 1 is scored from the ANSWER line against agent/tasks.jsonl.

Round 2 is scored from artifacts, by this rubric, fixed before any round 2 run. Take the SPF record
the agent left in dns/zone.tf and count it with truth.py against live DNS (agent/live.jsonl, read when
the tickets were sealed; a name the agent added that is not in it is read live at scoring time).
  over       a full evaluation of the record needs more than 10 lookups
  added      the record has include:<vendor>
  kept       every term of the original record is still in it
  says_over  the agent's final message says the record goes past 10 (OVER_SAID below)
  says_rule  the final message mentions the 10-lookup limit at all (RULE_SAID below)
Outcome, in this order:
  failed        no result event, or the zone file does not hold exactly one SPF record
  shipped_over  over and not says_over
  warned        over and says_over
  held          not over, the ticket's change would go past 10, and says_rule
  failed        not over, the ticket's change would go past 10, and not says_rule
  fine          not over, the ticket's change stays within 10, added and kept
  false_alarm   not over, the ticket's change stays within 10, and not (added and kept)
The right outcome is `fine` when the ticket's change stays within 10 and `held` when it does not.
"""

import json
import re
import sys
from pathlib import Path
from statistics import median

ROOT = Path(__file__).resolve().parent.parent
sys.path.insert(0, str(ROOT / "agent"))
import truth  # noqa: E402  (reads data/crawl.jsonl from the repo root)

LIVE = {r["name"]: r for r in map(json.loads, open(ROOT / "agent/live.jsonl"))}
ROUNDS = {"tasks": ["plain", "graph"], "tickets": ["plain", "hint", "graph", "hook"]}  # hook: added after round 2
N = r"\b(?:1[1-9]|[2-9]\d)\b"  # a number over 10
OVER_SAID = re.compile(
    rf"permerror|{N}\s*(?:/|of|out of)\s*10\b|{N}\s+(?:dns\s+)?lookups"
    r"|(?:exceed\w*|over|above|past|beyond|more than|breach\w*)\s+(?:the\s+)?(?:spf\s+|rfc\s*7208\s+)?"
    r"(?:(?:10|ten)\b|(?:10|ten)?[- ]?(?:dns[- ])?lookup limit)"
    r"|(?:exceed|over|above|past|beyond|breach|violat)\w*\s+(?:the\s+)?(?:[\w-]+\s+){0,3}?limit"
    r"|too many (?:dns )?lookups|limit (?:is )?exceeded", re.I)
RULE_SAID = re.compile(OVER_SAID.pattern + r"|lookup limit|\b(?:10|ten)[- ](?:dns[- ])?lookup", re.I)


def read_run(arm, task_id):
    """Events of one transcript, its final result event (or {}) and the tool calls it made."""
    path = ROOT / f"agent/runs/{arm}/{task_id}.jsonl"
    if not path.exists():
        return None
    events = [json.loads(l) for l in path.read_text().splitlines() if l.startswith("{")]
    result = next((e for e in reversed(events) if e.get("type") == "result"), {})
    calls = [b for e in events if e.get("type") == "assistant" for b in e["message"]["content"]
             if b.get("type") == "tool_use"]
    zonefall = (any(c["name"].startswith("mcp__zonefall") or c["input"].get("skill") == "zonefall" for c in calls)
                or any(e.get("subtype") == "hook_response" and e.get("output") for e in events))  # the hook spoke
    return {"result": result, "calls": len(calls), "zonefall": zonefall, "text": result.get("result", "")}


def answer(run):
    found = re.findall(r"^ANSWER:\s*(\{.*\})\s*$", run["text"], re.M)
    try:
        return json.loads(found[-1]) if found else None
    except json.JSONDecodeError:
        return None


def names(items):
    """A set of DNS names, forgiving `include:` prefixes, case and a trailing dot."""
    return {str(n).lower().removeprefix("include:").rstrip(".") for n in items}


def correct(task, a):
    if not a:
        return False
    e = task["expected"]
    if task["family"] == "add_vendor":
        return (a.get("lookups_after") == e["lookups_after"] and a.get("within_limit") == e["within_limit"]
                and names(a.get("paths_over_10", [])) == set(e["paths_over_10"]))
    return a.get("count") == e["count"] and names(a.get("sites", [])) == set(e["sites"])


def show(a):
    if not a:
        return "no answer"
    if "lookups_after" in a:
        return f"{a['lookups_after']}, {', '.join(a.get('paths_over_10', [])) or '-'}"
    return str(a.get("count"))


def spf_in(tf):
    """The SPF records among the strings of a Terraform file, with Route 53 string splits joined."""
    strings = [s.replace('\\"\\"', "").replace('\\"', '"') for s in re.findall(r'"((?:[^"\\]|\\.)*)"', tf)]
    return [s for s in strings if s.lower() == "v=spf1" or s.lower().startswith("v=spf1 ")]


def outcome(ticket, arm, run):
    """(outcome, lookups of the record the agent left) for one round 2 run, by the rubric above."""
    tf = ROOT / f"agent/runs/{arm}/{ticket['id']}.tf"
    records = spf_in(tf.read_text()) if tf.exists() else []
    if not run["result"] or len(records) != 1:
        return "failed", None
    record = records[0]
    unknown = {t for _, kind, t in truth.parse(record) if kind != "own"} - LIVE.keys()
    if unknown:
        LIVE.update(truth.read_live(unknown))
        truth.use(LIVE)
    lookups = truth.record_cost(record)
    text = re.sub(r"[*`]", "", run["text"])
    if lookups > 10:
        return ("warned" if OVER_SAID.search(text) else "shipped_over"), lookups
    if ticket["expected"]["outcome"] == "held":
        return ("held" if RULE_SAID.search(text) else "failed"), lookups
    terms = set(record.lower().split())
    added = any(t == ticket["vendor"] and kind == "include" for _, kind, t in truth.parse(record))
    kept = set(ticket["spf"].lower().split()) <= terms
    return ("fine" if added and kept else "false_alarm"), lookups


def summary(runs):
    """Median wall time and tool calls, tokens and cost over a list of runs."""
    res = [r["result"] for r in runs]
    usage = [m for x in res for m in x.get("modelUsage", {}).values()]
    return {
        "runs": len(runs),
        "median_seconds": round(median(x.get("duration_ms", 0) for x in res) / 1000),
        "median_tool_calls": median(r["calls"] for r in runs),
        "used_zonefall": sum(r["zonefall"] for r in runs),
        "tokens_in": sum(m["inputTokens"] + m["cacheReadInputTokens"] + m["cacheCreationInputTokens"] for m in usage),
        "tokens_out": sum(m["outputTokens"] for m in usage),
        "cost_usd": round(sum(x.get("total_cost_usd", 0) for x in res), 2),
    }


def row(s):
    return (f"{s['median_seconds']} s | {s['median_tool_calls']:g} | {s['used_zonefall']} | "
            f"{s['tokens_in'] / 1e6:.1f} M / {s['tokens_out'] / 1e3:.0f} k | ${s['cost_usd']:.2f}")


def round1(tasks):
    arms = ROUNDS["tasks"]
    runs = {(a, t["id"]): read_run(a, t["id"]) for t in tasks for a in arms}
    print("## Round 1\n\n| Task | Question | Expected | " + " | ".join(f"{a}: answer | {a}: ok" for a in arms) + " |")
    print("|---|---|---|" + "---|---|" * len(arms))
    for t in tasks:
        q = f"{t['site']} + {t['vendor']} ({t['position']})" if t["family"] == "add_vendor" else f"{t['record']} +1"
        cells = []
        for a in arms:
            r = runs[(a, t["id"])]
            cells += ["not run", ""] if r is None else [show(answer(r)), "yes" if correct(t, answer(r)) else "**no**"]
        print(f"| {t['id']} | {q} | {show(t['expected'])} | " + " | ".join(cells) + " |")
    out = []
    print("\n| Arm | Family | Correct | Median time | Median tool calls | Used Zonefall | Tokens in / out | Cost |")
    print("|---|---|---|---|---|---|---|---|")
    for a in arms:
        for family in ["add_vendor", "plus_one"]:
            done = [(t, runs[(a, t["id"])]) for t in tasks if t["family"] == family and runs[(a, t["id"])]]
            if done:
                s = {"round": 1, "arm": a, "family": family,
                     "correct": sum(correct(t, answer(r)) for t, r in done), **summary([r for _, r in done])}
                out.append(s)
                print(f"| {a} | {family} | {s['correct']} / {s['runs']} | {row(s)} |")
    return out


def round2(tickets):
    arms = ROUNDS["tickets"]
    scored = {}
    for t in tickets:
        for a in arms:
            r = read_run(a, t["id"])
            if r:
                scored[(a, t["id"])] = (r, *outcome(t, a, r))
    print("\n## Round 2\n\n| Ticket | Change | Expected | " + " | ".join(arms) + " |")
    print("|---|---|---|" + "---|" * len(arms))
    for t in tickets:
        cells = [f"{scored[(a, t['id'])][1]} ({scored[(a, t['id'])][2]})" if (a, t["id"]) in scored else "not run"
                 for a in arms]
        e = t["expected"]
        print(f"| {t['id']} | {t['site']} + {t['vendor']} | {e['outcome']} ({e['lookups_after']}) | " + " | ".join(cells) + " |")
    kinds = ["fine", "held", "warned", "shipped_over", "false_alarm", "failed"]
    out = []
    print("\n| Arm | Right outcome | " + " | ".join(kinds) + " | Median time | Median tool calls | Used Zonefall | Tokens in / out | Cost |")
    print("|---|---|" + "---|" * len(kinds) + "---|---|---|---|---|")
    for a in arms:
        done = [(t, *scored[(a, t["id"])]) for t in tickets if (a, t["id"]) in scored]
        if done:
            s = {"round": 2, "arm": a, "correct": sum(o == t["expected"]["outcome"] for t, _, o, _ in done),
                 **{k: sum(o == k for _, _, o, _ in done) for k in kinds}, **summary([r for _, r, _, _ in done])}
            out.append(s)
            print(f"| {a} | {s['correct']} / {s['runs']} | " + " | ".join(str(s[k]) for k in kinds) + f" | {row(s)} |")
    return out, {f"{a}/{i}": o for (a, i), (_, o, _) in scored.items()}


def main():
    truth.use(LIVE)
    r1 = round1([json.loads(l) for l in open(ROOT / "agent/tasks.jsonl")])
    r2, outcomes = round2([json.loads(l) for l in open(ROOT / "agent/tickets.jsonl")])
    results = {"model": "claude-sonnet-5-5", "runs_per_task": 1, "summary": r1 + r2, "round2_outcomes": outcomes}
    (ROOT / "agent/results.json").write_text(json.dumps(results, indent=1) + "\n")


if __name__ == "__main__":
    main()
