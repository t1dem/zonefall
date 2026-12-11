# Zonefall for coding agents

- `zonefall_mcp.py`: MCP server (stdio) with two tools. `query` runs any file in `queries/`;
  `whatif` applies a change inside a transaction, reads the damage with the same queries and rolls back.
- `SKILL.md`: tells a coding agent when to consult Zonefall and which call answers which question.
- `spf_hook.py`: a hook for Claude Code and Codex that counts every SPF record in a file the agent
  just edited and shows the agent a blocking error when one needs more than 10 lookups. `test_hook.py`
  checks it.
- `truth.py`, `tasks.jsonl`, `bench.py`, `score.py`, `runs/`, `RESULTS.md`: the benchmark of the same
  agent with and without these tools.

## Why not only `relate serve --mcp`

Relate ships an MCP server: `relate serve --mcp stdio --read-only --database store/zonefall.rl`. It has
two tools, `read_cypher` and `get_schema`, and rejects writes, so it cannot run the what-if, which
writes, reads and rolls back. `zonefall_mcp.py` is one file over the `relate` Python package
(`relate-db` 1.6.0, installed by `make setup`). It opens the store per call, so the CLI and the web
build still work while it runs.

Do not point both servers at the same file: a running `relate serve` holds `store/zonefall.rl` and the
what-if then fails with `storage locked`. For ad-hoc Cypher next to Zonefall, serve a copy.

## Add it to Claude Code

From the repo root, after `make setup`:

```bash
claude mcp add zonefall -e RELATE_TELEMETRY=0 -- "$PWD/.venv/bin/python" "$PWD/agent/zonefall_mcp.py"
mkdir -p ~/.claude/skills/zonefall && cp agent/SKILL.md ~/.claude/skills/zonefall/
```

Or as `.mcp.json` in the project where you edit DNS (use absolute paths):

```json
{
  "mcpServers": {
    "zonefall": {
      "command": "/path/to/zonefall/.venv/bin/python",
      "args": ["/path/to/zonefall/agent/zonefall_mcp.py"],
      "env": {"RELATE_TELEMETRY": "0"}
    }
  }
}
```

## Add it to Codex

Codex CLI reads the same MCP server and the same skill file. The setup below was configured with
`codex-cli` 0.177.1 (`codex mcp list` and the skill list confirm it), but no Codex agent session has
run it yet; the question at the end of this section is the check. From the repo root, after
`make setup`:

```bash
codex mcp add zonefall --env RELATE_TELEMETRY=0 -- "$PWD/.venv/bin/python" "$PWD/agent/zonefall_mcp.py"
mkdir -p ~/.agents/skills/zonefall && cp agent/SKILL.md ~/.agents/skills/zonefall/
```

`codex mcp add` writes this to `~/.codex/config.toml`; you can also write it by hand, or put it in
`.codex/config.toml` of a trusted project:

```toml
[mcp_servers.zonefall]
command = "/path/to/zonefall/.venv/bin/python"
args = ["/path/to/zonefall/agent/zonefall_mcp.py"]

[mcp_servers.zonefall.env]
RELATE_TELEMETRY = "0"
```

For one project only, put the skill in `.agents/skills/zonefall/SKILL.md` of that repo instead of
your home folder. `codex mcp list` shows `zonefall ... enabled`, and `/skills` inside Codex lists
`zonefall`. Then ask "use zonefall: can posthog.com add include:spf.protection.outlook.com as its
first term?" It should answer 11 lookups, as Claude Code does.

## Add it to Antigravity

Antigravity (the IDE, the app and the `agy` CLI) reads the same server and skill. Its MCP file is
`~/.gemini/config/mcp_config.json` for every project, or `.agents/mcp_config.json` in one workspace,
in the same shape as Claude Code's `.mcp.json` (use absolute paths):

```json
{
  "mcpServers": {
    "zonefall": {
      "command": "/path/to/zonefall/.venv/bin/python",
      "args": ["/path/to/zonefall/agent/zonefall_mcp.py"],
      "env": {"RELATE_TELEMETRY": "0"}
    }
  }
}
```

In the IDE the same file opens from the agent panel: ... > MCP Servers > Manage MCP Servers > View
raw config. The skill goes to `~/.gemini/config/skills/zonefall/SKILL.md`, or to
`.agents/skills/zonefall/SKILL.md` in one workspace:

```bash
mkdir -p ~/.gemini/config/skills/zonefall && cp agent/SKILL.md ~/.gemini/config/skills/zonefall/
```

Check it with `agy mcp list` or `/mcp` in the CLI (`zonefall` with a check mark), or the MCP Servers
panel in the IDE. This setup was checked against the Antigravity docs, not run in Antigravity.

Antigravity has no equivalent of the hook below. Its `PostToolUse` hook returns nothing to the
agent, so it cannot block an edit or tell the agent the record is over 10. In Antigravity Zonefall
works through the skill and the MCP server only.

Every setup above uses the agent's own documented config files and the agent's own login. Zonefall
reads a local file and never touches the agent's account, token or API, so it does not put an
account at risk.

## Check it in one minute

```bash
printf '%s\n' '{"jsonrpc":"2.0","id":1,"method":"tools/call","params":{"name":"whatif","arguments":{"change":"plus_one","record":"spf.mailjet.com"}}}' \
  | .venv/bin/python agent/zonefall_mcp.py
```

Expect `"count": 5` (oup.com, cdiscount.com, ladepeche.fr, webflow.com, preply.com) and
`"store_unchanged": true`. Then `claude mcp list` shows `zonefall: ... Connected`, and in Claude Code
"use zonefall: can posthog.com add include:spf.protection.outlook.com as its first term?" answers
11 lookups, with the `mailgun.org` sender path needing 11 of 10 allowed lookups.

## Add the hook (Claude Code and Codex)

The skill works when the agent decides to use it. The hook runs after every `Edit` or `Write`, whatever
the agent decided. It reads each SPF record in the file (quoted strings, as in Terraform or a zone file,
or a bare `v=spf1` line), takes the cost of every include target from `queries/lookups.cypher` on the
store, and adds the record's own `a`, `mx`, `exists` and `ptr` terms. Past 10 it exits 2 and Claude Code
or Codex shows its message to the agent next to the edit. A record within 10 passes silently, unless a target
is missing from the snapshot (the count is then a floor) or is already evaluated inside another include
of the same record (`queries/paths.cypher`); those notes reach the agent as context. Any error in the
hook itself exits 0 with one line on stderr.

The file has already been written when the hook runs; the agent reads the message and fixes or reverts
it. Edits made through `Bash` (`sed -i`, a heredoc) do not trigger it.

`.claude/settings.json` in the project where you edit DNS (use absolute paths):

```json
{
  "hooks": {
    "PostToolUse": [
      {
        "matcher": "Edit|Write",
        "hooks": [{"type": "command", "command": "/path/to/zonefall/.venv/bin/python /path/to/zonefall/agent/spf_hook.py"}]
      }
    ]
  }
}
```

For Codex, the same hook goes in `~/.codex/hooks.json` (or `.codex/hooks.json` of a trusted
project) with the matcher `apply_patch`, which covers every file edit Codex makes. Codex sends the
patch instead of a file path; the hook reads the file names from it. This follows the Codex hooks
docs and is covered by `test_hook.py`, but has not been run inside a live Codex session. Codex runs
a new hook only after you trust it: open Codex and run `/hooks`. A patch Codex runs through the
shell (an `apply_patch` heredoc) does not trigger it, the same limit as `Bash` edits in Claude Code.

```json
{
  "hooks": {
    "PostToolUse": [
      {
        "matcher": "apply_patch",
        "hooks": [{"type": "command", "command": "/path/to/zonefall/.venv/bin/python /path/to/zonefall/agent/spf_hook.py"}]
      }
    ]
  }
}
```

Check it without an agent, from the repo root:

```bash
printf '@ 300 IN TXT "v=spf1 include:spfa.blizzard.com include:mailgun.org -all"\n' > /tmp/zone.db && \
  echo '{"tool_input": {"file_path": "/tmp/zone.db"}}' | .venv/bin/python agent/spf_hook.py; echo "exit $?"
```

```
Zonefall, counted on the DNS snapshot of 2026-12-10, in zone.db:
The SPF record `v=spf1 include:spfa.blizzard.com include:mailgun.org -all` needs 12 of 10 allowed lookups read to the end; a check that gets that far returns permerror (RFC 7208, 4.6.4).
- mail through mailgun.org needs 8 to 12 of 10 allowed lookups on this path
exit 2
```

`.venv/bin/python -m pytest -q agent/test_hook.py` runs the same check, a record within 10 that passes
silently, a malformed payload that exits 0, and the same cases as Codex sends them (an `apply_patch`
that updates, adds or only deletes a file).

## Run the benchmark

```bash
make -C agent bench                 # round 1: 28 tasks x 2 arms; round 2: 14 tickets x 4 arms; then the tables
make -C agent task ID=b07 ARM=graph # one task, one arm (ARM=all for every arm of its round)
make -C agent score                 # rescore the saved transcripts
make -C agent truth                 # recompute expected answers from data/crawl.jsonl
```

Needs `claude` (Claude Code) logged in and `make setup` done. See `RESULTS.md` for the setup, the
numbers and what they mean.
