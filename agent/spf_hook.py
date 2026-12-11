"""PostToolUse hook for Claude Code (Edit, Write) and Codex (apply_patch): count every SPF record in
each file just written.

The cost of each include target comes from queries/lookups.cypher on the Zonefall store; the record's
own a, mx, exists and ptr terms cost one each. A record that needs more than 10 lookups read to the
end exits 2, which Claude Code and Codex show to the model as a blocking error next to the tool
result. Notes on a record within 10 (a target missing from the snapshot, a vendor already reached
inside another include) go back as additionalContext. Anything else exits 0 quietly, and so does any
internal error: a hook must not break the session it guards.

Claude Code sends the file in tool_input.file_path. Codex sends the whole patch in tool_input.command;
the files are read from its `*** Add File:`, `*** Update File:` and `*** Move to:` lines, relative to
the payload's cwd. Both treat exit 2 with the message on stderr as a block and read additionalContext
from hookSpecificOutput.

Settings: {"matcher": "Edit|Write", "hooks": [{"type": "command",
           "command": "/path/to/zonefall/.venv/bin/python /path/to/zonefall/agent/spf_hook.py"}]}
(Codex: the same in ~/.codex/hooks.json with "matcher": "apply_patch")
"""

import json
import re
import sys
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
STORE = ROOT / "store/zonefall.rl"
sys.path.insert(0, str(ROOT))
from crawler.spf import parse  # noqa: E402  (one parser for the crawl and for the hook)


def spf_in(text):
    """SPF records among the quoted strings of a file (Route 53 string splits joined, as score.py
    reads them), or, when none is quoted, from `v=spf1` to the end of a line."""
    strings = [s.replace('\\"\\"', "").replace('\\"', '"') for s in re.findall(r'"((?:[^"\\]|\\.)*)"', text)]
    found = [s for s in strings if s.lower() == "v=spf1" or s.lower().startswith("v=spf1 ")]
    return found or re.findall(r"\bv=spf1(?: [^\n\"']*)?", text, re.I)


PATCH_FILE = re.compile(r"^\*\*\* (?:Add File|Update File|Move to): (.+?)\s*$", re.M)


def written(payload):
    """The files a PostToolUse payload says were just written: Claude Code's file_path, or every file
    added, updated or moved to in a Codex apply_patch (deleted files are gone and need no count)."""
    tool_input = payload["tool_input"]
    if tool_input.get("file_path"):
        return [Path(tool_input["file_path"])]
    cwd = Path(payload.get("cwd") or ".")
    patch = tool_input["command"]
    patch = " ".join(patch) if isinstance(patch, list) else patch
    # a file moved away no longer exists at its old name, so is_file drops it
    return [cwd / p for p in dict.fromkeys(PATCH_FILE.findall(patch)) if (cwd / p).is_file()]


def terms(record):
    """[(kind, target)] in record order, from the crawler's parser; kind is 'include', 'redirect' or 'own'."""
    p = parse(record)
    ordered = sorted([(pos, "include", t) for pos, t in p["includes"]] + [(pos, "own", None) for pos in p["own_pos"]])
    return [(kind, t) for _, kind, t in ordered] + ([("redirect", p["redirect"])] if p["redirect"] else [])


def check(conn, query, record):
    """(message, blocking) for one record, or None when there is nothing to say."""
    ts = terms(record)
    targets = list(dict.fromkeys(t for kind, t in ts if kind != "own"))
    cost, missing = {}, []
    for t in targets:
        rows = list(conn.execute(query["lookups"], {"name": t}))
        cost[t] = dict(rows[0])["lookups"] if rows else 0
        if not rows:
            missing.append(t)
    spent, over = 0, []
    for kind, t in ts:
        if kind == "include" and spent + 1 + cost[t] > 10:
            over.append((t, spent + 1, spent + 1 + cost[t]))
        spent += 1 if kind == "own" else 1 + cost[t]
    includes = [t for kind, t in ts if kind == "include"]
    inside = {t: s for t in includes for s in includes
              if s != t and list(conn.execute(query["paths"], {"seed": s, "name": t}))}
    lines = []
    if spent > 10:
        lines.append(f"The SPF record `{record}` needs {spent} of 10 allowed lookups read to the end; "
                     "a check that gets that far returns permerror (RFC 7208, 4.6.4).")
        lines += [f"- mail through {t} needs {f'{lo} to {hi}' if lo < hi else hi} of 10 allowed lookups on this path"
                  for t, lo, hi in over]
    elif missing or inside:
        lines.append(f"The SPF record `{record}` needs {spent} of 10 allowed lookups read to the end.")
    if missing:
        lines.append(f"Not in the Zonefall snapshot, counted as one lookup each, so {spent} is a floor: "
                     + ", ".join(missing) + ".")
    lines += [f"include:{t} is already evaluated inside include:{s}; the second include authorises "
              "nothing new and costs its lookups again." for t, s in inside.items()]
    return ("\n".join(lines), spent > 10) if lines else None


def main():
    try:
        payload = json.load(sys.stdin)
        cwd = Path(payload.get("cwd") or ".").resolve()
        found = {}  # shown name -> [(message, blocking)]
        for path in written(payload):
            records = spf_in(path.read_text(errors="replace"))
            if records:
                # Relative to cwd, not the bare name: one Codex patch can touch dns/zone.tf and prod/zone.tf.
                path = path.resolve()
                found[str(path.relative_to(cwd)) if path.is_relative_to(cwd) else str(path)] = records
        if not found:
            return 0
        import relate  # only when there is a record to count: the store open is the slow part

        query = {q: (ROOT / f"queries/{q}.cypher").read_text() for q in ("lookups", "paths")}
        conn = relate.connect(str(STORE), read_only=True)
        try:
            found = {name: [r for r in (check(conn, query, rec) for rec in recs) if r] for name, recs in found.items()}
        finally:
            conn.close()
    except Exception as e:
        print(f"spf_hook: skipped, {type(e).__name__}: {e}", file=sys.stderr)
        return 0
    found = {name: msgs for name, msgs in found.items() if msgs}
    if any(blocking for msgs in found.values() for _, blocking in msgs):
        for name, msgs in found.items():
            print(f"Zonefall, counted on the DNS snapshot of 2026-12-10, in {name}:", file=sys.stderr)
            print("\n".join(m for m, _ in msgs), file=sys.stderr)
        return 2
    if found:
        print(json.dumps({"hookSpecificOutput": {"hookEventName": "PostToolUse",
                                                 "additionalContext": "\n".join(m for msgs in found.values() for m, _ in msgs)}}))
    return 0


if __name__ == "__main__":
    sys.exit(main())
