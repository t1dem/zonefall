"""Run the benchmark: the same agent, the same prompt and shell, with and without the Zonefall MCP tools.

    python3 agent/bench.py                 # every task, both arms
    python3 agent/bench.py graph a03 b07   # some tasks, one arm (graph, plain or both)

Each run gets a fresh temp directory holding only crawl.jsonl (the snapshot both arms answer from),
so the agent cannot see the repo, the expected answers or the other arm. The graph arm also gets the
MCP server on its own copy of the store. Transcripts go to agent/runs/<arm>/<task>.jsonl.
"""

import json
import os
import shutil
import subprocess
import sys
import tempfile
from concurrent.futures import ThreadPoolExecutor
from pathlib import Path

MODEL = "claude-sonnet-5-5"
ROOT = Path(__file__).resolve().parent.parent
RUNS = ROOT / "agent/runs"

PREAMBLE = """\
The file crawl.jsonl in the current directory is a DNS snapshot read on 2026-12-10: one JSON object per \
DNS name, with `name`, `rank` (Tranco rank for the 5000 ranked sites, null for names reached only through \
includes), `status` ('spf', 'no_spf', 'nxdomain', 'error', 'macro') and `spf` (the raw SPF record, when \
status is 'spf'). It holds the whole SPF include tree of every ranked site. `dig` works, but answer for \
the snapshot, not for live DNS.

Count lookups like this. A full evaluation of a record needs one lookup per include: or redirect= term \
and one per a, mx, exists or ptr term, in the record and in every record it reaches. A record reached \
through two paths is counted twice. A redirect= is ignored when the record has an all term. Includes are \
followed at most 10 levels below the site. A target whose status is not 'spf' costs its one lookup and \
nothing below it. More than 10 lookups returns permerror.

A sender path is one direct include: term of a site. Evaluation runs left to right, so mail matched \
inside that include is checked with at most max_lookups = the lookups of every term before it plus the \
include and everything below it.

"""

FORMATS = {
    "add_vendor": 'ANSWER: {"lookups_after": <int>, "within_limit": <bool>, "paths_over_10": [<sender>, ...]}',
    "plus_one": 'ANSWER: {"count": <int>, "sites": [<site>, ...]}',
}


def run(task, arm):
    out = RUNS / arm / f"{task['id']}.jsonl"
    out.parent.mkdir(parents=True, exist_ok=True)
    prompt = PREAMBLE + task["prompt"] + f"\n\nEnd your reply with exactly one line:\n{FORMATS[task['family']]}"
    tools = "Bash,Read,Write,Edit,Grep,Glob"
    with tempfile.TemporaryDirectory() as tmp:
        work = Path(tmp, "work")
        work.mkdir()
        shutil.copy(ROOT / "data/crawl.jsonl", work)
        args = ["claude", "-p", prompt, "--model", MODEL, "--output-format", "stream-json", "--verbose",
                "--setting-sources", "", "--strict-mcp-config", "--tools", tools,
                "--permission-mode", "dontAsk", "--no-session-persistence", "--max-budget-usd", "3"]
        if arm == "graph":
            shutil.copy(ROOT / "store/zonefall.rl", tmp)
            server = {"command": str(ROOT / ".venv/bin/python"),
                      "args": [str(ROOT / "agent/zonefall_mcp.py"), str(Path(tmp, "zonefall.rl"))],
                      "env": {"RELATE_TELEMETRY": "0"}}
            Path(tmp, "mcp.json").write_text(json.dumps({"mcpServers": {"zonefall": server}}))
            args += ["--mcp-config", str(Path(tmp, "mcp.json")), "--allowedTools", tools + ",mcp__zonefall"]
        else:
            args += ["--allowedTools", tools]
        env = dict(os.environ, CLAUDE_CODE_DISABLE_AUTO_MEMORY="1")
        try:
            proc = subprocess.run(args, cwd=work, env=env, capture_output=True, text=True, timeout=1800)
            out.write_text(proc.stdout)
        except subprocess.TimeoutExpired as e:
            out.write_text(e.stdout.decode() if e.stdout else "")
    print(f"{arm} {task['id']} done", flush=True)


def main():
    arms = ["plain", "graph"] if len(sys.argv) < 2 or sys.argv[1] == "both" else [sys.argv[1]]
    ids = set(sys.argv[2:])
    tasks = [json.loads(l) for l in open(ROOT / "agent/tasks.jsonl")]
    jobs = [(t, arm) for t in tasks if not ids or t["id"] in ids for arm in arms]
    with ThreadPoolExecutor(4) as pool:
        list(pool.map(lambda job: run(*job), jobs))


if __name__ == "__main__":
    main()
