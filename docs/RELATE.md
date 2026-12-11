# Notes on Relate 1.6

What we learned building on Relate 1.6.0 (CLI, `relate-db` for Python, `@relate/relate-wasm`), for
anyone building something similar.

## One store, three runtimes

- `store/zonefall.rl` is built with the Python package and cloned once with `relate clone`: a clone
  holds the current state without the WAL history, which keeps the committed file at 1.1 MB.
- A rebuild gives the same graph and different bytes. Tests compare rows, not files.
- The WASM build (1.6.0) opens `:memory:` and `opfs://` stores and cannot open a `.rl` file, so the
  browser loads `data/graph.json` with three `UNWIND` statements. Opening a bundle from bytes
  (`RelateDb.openBundle`) is merged upstream for a later release
  ([relate#1382](https://github.com/relatedb/relate/issues/1382)).
- Load time, 8,449 nodes and 18,436 relationships: one statement that created orgs with `FOREACH`
  per domain and edges by list position (`domains[e.from]`) took 1.55 s; orgs, then domains, then
  edges matched by name through the unique constraints take 0.9 s. Carrying the list of created
  nodes through more than one `UNWIND` is slower still (5.8 s).

## CLI

```bash
relate --database store/zonefall.rl --read-only --mode envelope --max-rows 0 \
  --param 'name="github.com"' "$(cat queries/lookups.cypher)"
```

- Quote string parameters as JSON. A bare `--param name=1password.com` starts like a number and exits 2.
- Under an agent harness the CLI caps output at 100 rows; `--max-rows 0` lifts the cap.
- `RELATE_TELEMETRY=0` turns off usage metrics.
- A `.rl` file cannot be opened read-only while a writer holds it. Run a what-if on a copy if
  something else has the store open.

## Transactions

- CLI: `.begin` and `.rollback` are dot commands in a piped script.
- Python: `conn.autocommit = False`, write, read, `conn.rollback()`. Closing a connection without
  commit, or killing the process inside the transaction, leaves the store byte-identical.
- WASM: `db.begin()`, `db.commit()`, `db.rollback()` work in 1.6.0; `BEGIN` as Cypher is a syntax
  error. The reference page's "Not in this build" table still lists explicit transactions as absent.
- A statement error fails the transaction and only `rollback()` clears it, so the app wraps the write
  and the reads in `try { ... } finally { db.rollback() }`.

## WASM details

- `db.execute(cypher, paramsJson)` is synchronous and returns a JSON envelope:
  `{columns, rows, stats, notifications, elapsed_ms, plan, error, ...}`. A failing statement sets
  `error` and does not throw.
- A trailing `;` makes a second, empty statement; the app strips it from the query files.
- `relate.js` has to be loaded by URL at runtime and sit next to `relate_bg.wasm`. The engine is
  9.5 MB, 3.4 MB compressed, which is most of the cold start.
- Passing `{readOnly: true}` to `execute` rejects writes; every named query runs that way.
- `plan` in the envelope is null for a plain statement. Prefixing it with `PROFILE` fills it with the
  operator tree and actual rows for about 1 ms more, so the app runs every named query that way and
  shows the plan next to the result.

## MCP

`relate serve --mcp stdio --read-only --database store/zonefall.rl` gives an agent `read_cypher` and
`get_schema` on the store with no code. It runs one statement per call, so it cannot write, read and
roll back in one transaction. `agent/zonefall_mcp.py` is the small server that does.
