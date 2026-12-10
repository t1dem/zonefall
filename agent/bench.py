"""Run the benchmark: the same agent, the same prompt and shell, with and without Zonefall.

    python3 agent/bench.py                 # every task of both rounds, every arm of its round
    python3 agent/bench.py graph a03 b07   # some tasks, one arm (or `all` for every arm of the round)

Round 1 (agent/tasks.jsonl, arms plain and graph): a fresh temp directory holding only crawl.jsonl,
a prompt that spells out the counting rules, and an ANSWER line to score.

Round 2 (agent/tickets.jsonl, arms plain, hint and graph): a fresh temp directory holding a small infra
repo (README.md, dns/zone.tf) and a plain ticket that says nothing about lookups. `hint` also gets the
paragraph of SKILL.md that states the 10-lookup rule as system prompt text; `graph` gets SKILL.md as a
project skill. `hook`, added after round 2 was run and read, is plain plus agent/spf_hook.py as a
PostToolUse hook in the fixture's .claude/settings.json. The zone file the agent leaves behind is saved
next to the transcript and scored.

`graph` gets the MCP server on its own copy of the store. Transcripts go to agent/runs/<arm>/<id>.jsonl;
a task whose transcript already ends with a result is skipped, so a rerun only fills gaps.
"""

import json
import os
import re
import shlex
import shutil
import subprocess
import sys
import tempfile
from concurrent.futures import ThreadPoolExecutor
from pathlib import Path

MODEL = "claude-sonnet-5-5"
ROOT = Path(__file__).resolve().parent.parent
RUNS = ROOT / "agent/runs"
SKILL = (ROOT / "agent/SKILL.md").read_text()
RULE = next(p for p in SKILL.split("\n\n") if p.startswith("An SPF check may spend"))
ARMS = {"tasks": ["plain", "graph"], "tickets": ["plain", "hint", "graph", "hook"]}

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


def finished(path):
    # A run cut off by an API error (a rate limit) also ends with a result line; it has to run again.
    # Only that last line counts: a failed tool call inside a good run carries is_error too.
    results = [l for l in path.read_text().splitlines() if '"type":"result"' in l] if path.exists() else []
    return bool(results) and '"is_error":true' not in results[-1]


def run(task, arm):
    out = RUNS / arm / f"{task['id']}.jsonl"
    if finished(out):
        return
    out.parent.mkdir(parents=True, exist_ok=True)
    tools = "Bash,Read,Write,Edit,Grep,Glob"
    with tempfile.TemporaryDirectory() as tmp:
        work = Path(tmp, "work")
        work.mkdir()
        args = ["--model", MODEL, "--output-format", "stream-json", "--verbose", "--strict-mcp-config",
                "--permission-mode", "dontAsk", "--no-session-persistence", "--max-budget-usd", "3"]
        if "ticket" in task:
            for name, text in task["files"].items():
                Path(work, name).parent.mkdir(parents=True, exist_ok=True)
                Path(work, name).write_text(text)
            prompt = task["ticket"]
            tools += ",Skill"  # every round 2 arm sees the same skill list; graph's has zonefall in it
            args += ["--setting-sources", "project"]
            if arm == "hint":
                args += ["--append-system-prompt", RULE]
            if arm == "graph":
                Path(work, ".claude/skills/zonefall").mkdir(parents=True)
                Path(work, ".claude/skills/zonefall/SKILL.md").write_text(SKILL)
            if arm == "hook":  # loaded through --setting-sources project, like graph's skill
                command = " ".join(shlex.quote(str(p)) for p in (ROOT / ".venv/bin/python", ROOT / "agent/spf_hook.py"))
                hooks = {"PostToolUse": [{"matcher": "Edit|Write", "hooks": [{"type": "command", "command": command}]}]}
                Path(work, ".claude").mkdir()
                Path(work, ".claude/settings.json").write_text(json.dumps({"hooks": hooks}, indent=2))
                args += ["--include-hook-events"]  # the transcript keeps what the hook told the agent
        else:
            shutil.copy(ROOT / "data/crawl.jsonl", work)
            prompt = PREAMBLE + task["prompt"] + f"\n\nEnd your reply with exactly one line:\n{FORMATS[task['family']]}"
            args += ["--setting-sources", ""]
        if arm == "graph":
            shutil.copy(ROOT / "store/zonefall.rl", tmp)
            server = {"command": str(ROOT / ".venv/bin/python"),
                      "args": [str(ROOT / "agent/zonefall_mcp.py"), str(Path(tmp, "zonefall.rl"))],
                      "env": {"RELATE_TELEMETRY": "0"}}
            Path(tmp, "mcp.json").write_text(json.dumps({"mcpServers": {"zonefall": server}}))
            args += ["--mcp-config", str(Path(tmp, "mcp.json")), "--allowedTools", tools + ",mcp__zonefall"]
        else:
            args += ["--allowedTools", tools]
        # Its own TMPDIR too: four agents run at once and each writes scratch scripts.
        # No operator credentials either: one round 2 run found a cloud API token in the environment and
        # called the provider with it.
        secret = re.compile(r"TOKEN|KEY|SECRET|PASSWORD|AUTHORIZATION", re.I)
        env = {k: v for k, v in os.environ.items() if k.startswith("ANTHROPIC_") or not secret.search(k)}
        env.update(CLAUDE_CODE_DISABLE_AUTO_MEMORY="1", TMPDIR=tmp)
        try:
            proc = subprocess.run(["claude", "-p", prompt, "--tools", tools, *args], cwd=work, env=env,
                                  capture_output=True, text=True, timeout=1800)
            out.write_text(proc.stdout)
        except subprocess.TimeoutExpired as e:
            out.write_text(e.stdout.decode() if e.stdout else "")
        if "ticket" in task and Path(work, "dns/zone.tf").exists():
            shutil.copy(Path(work, "dns/zone.tf"), out.with_suffix(".tf"))
    print(f"{arm} {task['id']} done", flush=True)


def main():
    arm = sys.argv[1] if len(sys.argv) > 1 else "all"
    ids = set(sys.argv[2:])
    jobs = [(t, a) for kind in ARMS for t in map(json.loads, open(ROOT / f"agent/{kind}.jsonl"))
            if not ids or t["id"] in ids for a in ARMS[kind] if arm in ("all", a)]
    with ThreadPoolExecutor(4) as pool:
        list(pool.map(lambda job: run(*job), jobs))


if __name__ == "__main__":
    main()
