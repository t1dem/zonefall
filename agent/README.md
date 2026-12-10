# Zonefall for coding agents

- `zonefall_mcp.py`: MCP server (stdio) with two tools. `query` runs any file in `queries/`;
  `whatif` applies a change inside a transaction, reads the damage with the same queries and rolls back.
- `SKILL.md`: tells a coding agent when to consult Zonefall and which call answers which question.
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

## Check it in one minute

```bash
printf '%s\n' '{"jsonrpc":"2.0","id":1,"method":"tools/call","params":{"name":"whatif","arguments":{"change":"plus_one","record":"spf.mailjet.com"}}}' \
  | .venv/bin/python agent/zonefall_mcp.py
```

Expect `"count": 5` (oup.com, cdiscount.com, ladepeche.fr, webflow.com, preply.com) and
`"store_unchanged": true`. Then `claude mcp list` shows `zonefall: ... Connected`, and in Claude Code
"use zonefall: can posthog.com add include:spf.protection.outlook.com as its first term?" answers
11 lookups, with the `mailgun.org` sender path needing 11 of 10 allowed lookups.

## Run the benchmark

```bash
make -C agent bench                 # round 1: 28 tasks x 2 arms; round 2: 14 tickets x 3 arms; then the tables
make -C agent task ID=b07 ARM=graph # one task, one arm (ARM=all for every arm of its round)
make -C agent score                 # rescore the saved transcripts
make -C agent truth                 # recompute expected answers from data/crawl.jsonl
```

Needs `claude` (Claude Code) logged in and `make setup` done. See `RESULTS.md` for the setup, the
numbers and what they mean.
