"""Claude Code PostToolUse hook for Edit and Write: count every SPF record in the file just written.

The cost of each include target comes from queries/lookups.cypher on the Zonefall store; the record's
own a, mx, exists and ptr terms cost one each. A record that needs more than 10 lookups read to the
end exits 2, which Claude Code shows to the model as a blocking error next to the tool result. Notes
on a record within 10 (a target missing from the snapshot, a vendor already reached inside another
include) go back as additionalContext. Anything else exits 0 quietly, and so does any internal error:
a hook must not break the session it guards.

Settings: {"matcher": "Edit|Write", "hooks": [{"type": "command",
           "command": "/path/to/zonefall/.venv/bin/python /path/to/zonefall/agent/spf_hook.py"}]}
"""

import json
import re
import sys
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
STORE = ROOT / "store/zonefall.rl"


def spf_in(text):
    """SPF records among the quoted strings of a file (Route 53 string splits joined, as score.py
    reads them), or, when none is quoted, from `v=spf1` to the end of a line."""
    strings = [s.replace('\\"\\"', "").replace('\\"', '"') for s in re.findall(r'"((?:[^"\\]|\\.)*)"', text)]
    found = [s for s in strings if s.lower() == "v=spf1" or s.lower().startswith("v=spf1 ")]
    return found or re.findall(r"\bv=spf1(?: [^\n\"']*)?", text, re.I)


def terms(record):
    """[(kind, target)] up to the first all term; kind is 'include', 'redirect' or 'own'."""
    out = []
    for term in record.split()[1:]:
        low = term.lower().lstrip("+-~?")
        mech = low.split(":")[0].split("/")[0]
        if low.startswith("include:"):
            out.append(("include", low[8:].rstrip(".")))
        elif low.startswith("redirect="):
            out.append(("redirect", low[9:].rstrip(".")))
        elif mech in ("a", "mx", "exists", "ptr"):
            out.append(("own", None))
        elif mech == "all":  # RFC 7208 5.1: nothing after all is tested, and redirect is ignored
            return [t for t in out if t[0] != "redirect"]
    return out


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
        path = Path(json.load(sys.stdin)["tool_input"]["file_path"])
        records = spf_in(path.read_text(errors="replace"))
        if not records:
            return 0
        import relate  # only when there is a record to count: the store open is the slow part

        query = {q: (ROOT / f"queries/{q}.cypher").read_text() for q in ("lookups", "paths")}
        conn = relate.connect(str(STORE), read_only=True)
        try:
            found = [r for r in (check(conn, query, rec) for rec in records) if r]
        finally:
            conn.close()
    except Exception as e:
        print(f"spf_hook: skipped, {type(e).__name__}: {e}", file=sys.stderr)
        return 0
    if any(blocking for _, blocking in found):
        print(f"Zonefall, counted on the DNS snapshot of 2026-12-10, in {path.name}:", file=sys.stderr)
        print("\n".join(m for m, _ in found), file=sys.stderr)
        return 2
    if found:
        print(json.dumps({"hookSpecificOutput": {"hookEventName": "PostToolUse",
                                                 "additionalContext": "\n".join(m for m, _ in found)}}))
    return 0


if __name__ == "__main__":
    sys.exit(main())
