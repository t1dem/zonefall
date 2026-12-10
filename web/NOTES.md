# Relate WASM: what the web app relies on

Checked by experiment with `@relate/relate-wasm` 1.6.0 in Node 26 and headless Chrome, against
https://relatedb.ai/docs/reference/api/wasm.md and the package's `relate.d.ts`.

## Opening data

- The WASM build opens only `new RelateDb()` (in memory) and `RelateDb.open('opfs://name')` (dedicated
  worker). It cannot open a `.rl` file, from bytes or from a URL. So the app fetches `graph.json` (copied from
  `data/graph.json` by `scripts/sync.mjs`) and loads it into an in-memory store.
- The load is one statement (`LOAD_SNAPSHOT` in `src/engine/writes.ts`). Edges and orgs refer to list
  positions (`domains[e.from]`) instead of `MATCH (a:Domain {name: e.from})`: on a synthetic 22k-domain,
  80k-edge graph that took 1.9 s against 3.8 s for batched name lookups. The real snapshot (8,449 domains,
  10,019 edges, 5,754 orgs) loads in about 1.4 s.
- `relate.js` must be loaded by URL at runtime (`import('/relate/relate.js')`) and sit next to
  `relate_bg.wasm` and `snippets/`. The engine is 9.5 MB uncompressed.

## Statements, parameters, results

- `db.execute(cypher, paramsJson)` is synchronous and returns the envelope as JSON text:
  `{columns, columnTypes, rows, stats, notifications, elapsed_ms, parse_ms, plan_ms, execute_ms, plan_cache, error, plan}`.
  `rows` are objects keyed by column name. A failing statement does not throw: `error` is a string.
- Parameters are one JSON object as text. Typed values have to be built in Cypher (`date($d)`).
- A trailing `;` makes a second, empty statement; the app strips it from the query files.
- `CALL dbms.components()` reports `Relate 1.6.0`.

## Transactions

- `db.begin()`, `db.commit()`, `db.rollback()` work in 1.6.0. `BEGIN` as Cypher is a syntax error.
  The reference page's "Not in this build" table still lists explicit transactions as absent; it is out of date.
- Statements after `begin()` see the transaction's own writes. After `rollback()` a fingerprint of every
  record and edge is identical (`test/parity.test.ts`).
- A statement error fails the transaction; only `rollback()` clears it. The what-if wraps the
  mutation and the read in `try { … } finally { db.rollback() }`.

## Parity with the CLI

`npm test` loads `data/graph.json` the way the browser does, runs every named query with the parameters in
`tests/golden/*.json`, and asserts the same rows in the same order as the CLI returned from
`store/zonefall.rl`.
