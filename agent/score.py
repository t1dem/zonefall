"""Score the benchmark transcripts against agent/tasks.jsonl and print Markdown tables.

    python3 agent/score.py
"""

import json
import re
from pathlib import Path
from statistics import median

ROOT = Path(__file__).resolve().parent.parent
ARMS = ["plain", "graph"]


def read_run(arm, task_id):
    """The parsed ANSWER line, the final result event and the tool call count of one transcript."""
    path = ROOT / f"agent/runs/{arm}/{task_id}.jsonl"
    if not path.exists():
        return None
    events = [json.loads(l) for l in path.read_text().splitlines() if l.startswith("{")]
    result = next((e for e in reversed(events) if e.get("type") == "result"), {})
    calls = sum(
        b.get("type") == "tool_use"
        for e in events if e.get("type") == "assistant"
        for b in e["message"]["content"]
    )
    found = re.findall(r"^ANSWER:\s*(\{.*\})\s*$", result.get("result", ""), re.M)
    try:
        answer = json.loads(found[-1]) if found else None
    except json.JSONDecodeError:
        answer = None
    return {"answer": answer, "result": result, "calls": calls}


def names(items):
    """A set of DNS names, forgiving `include:` prefixes, case and a trailing dot."""
    return {str(n).lower().removeprefix("include:").rstrip(".") for n in items}


def correct(task, answer):
    if not answer:
        return False
    e = task["expected"]
    if task["family"] == "add_vendor":
        return (answer.get("lookups_after") == e["lookups_after"]
                and answer.get("within_limit") == e["within_limit"]
                and names(answer.get("paths_over_10", [])) == set(e["paths_over_10"]))
    return answer.get("count") == e["count"] and names(answer.get("sites", [])) == set(e["sites"])


def show(answer):
    if not answer:
        return "no answer"
    if "lookups_after" in answer:
        return f"{answer['lookups_after']}, {', '.join(answer.get('paths_over_10', [])) or '-'}"
    return str(answer.get("count"))


def main():
    tasks = [json.loads(l) for l in open(ROOT / "agent/tasks.jsonl")]
    runs = {(arm, t["id"]): read_run(arm, t["id"]) for t in tasks for arm in ARMS}

    print("| Task | Question | Expected | " + " | ".join(f"{a}: answer | {a}: ok" for a in ARMS) + " |")
    print("|---|---|---|" + "---|---|" * len(ARMS))
    for t in tasks:
        q = f"{t['site']} + {t['vendor']} ({t['position']})" if t["family"] == "add_vendor" else f"{t['record']} +1"
        cells = []
        for arm in ARMS:
            r = runs[(arm, t["id"])]
            cells += ["not run", ""] if r is None else [show(r["answer"]), "yes" if correct(t, r["answer"]) else "**no**"]
        print(f"| {t['id']} | {q} | {show(t['expected'])} | " + " | ".join(cells) + " |")

    print("\n| Arm | Family | Correct | Median wall time | Median tool calls | Tokens in / out | Cost |")
    print("|---|---|---|---|---|---|---|")
    for arm in ARMS:
        for family in ["add_vendor", "plus_one"]:
            done = [(t, runs[(arm, t["id"])]) for t in tasks if t["family"] == family and runs[(arm, t["id"])]]
            if not done:
                continue
            ok = sum(correct(t, r["answer"]) for t, r in done)
            res = [r["result"] for _, r in done]
            usage = [m for x in res for m in x.get("modelUsage", {}).values()]
            tokens_in = sum(m["inputTokens"] + m["cacheReadInputTokens"] + m["cacheCreationInputTokens"] for m in usage)
            tokens_out = sum(m["outputTokens"] for m in usage)
            print(f"| {arm} | {family} | {ok} / {len(done)} "
                  f"| {median(x.get('duration_ms', 0) for x in res) / 1000:.0f} s "
                  f"| {median(r['calls'] for _, r in done):.0f} "
                  f"| {tokens_in / 1e6:.1f} M / {tokens_out / 1e3:.0f} k "
                  f"| ${sum(x.get('total_cost_usd', 0) for x in res):.2f} |")


if __name__ == "__main__":
    main()
