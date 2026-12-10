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

## Measured

Production build served by `npx wrangler pages dev dist` (so `_headers` applies), headless Chrome at 1440 px, cold cache:

| | local | throttled (1.6 MB/s, 40 ms) |
|---|---|---|
| shell and input usable | 71 to 81 ms | about 200 ms |
| `#/check/github.com` result (snapshot) | 2.4 s | 5.0 s |
| `#/what-if/_spf.google.com` result | 2.9 s | 5.5 s |
| `#/check/neo4j.com` result (live DoH) | 2.4 s | 5.0 s |

- Most of the wait is the engine: `relate_bg.wasm` is 9.5 MB (3.4 MB gzip). The snapshot load (parse `graph.json` and
  the one `LOAD_SNAPSHOT` statement) takes 1.4 s; the header shows the measured figure. App JS 82 kB gzip, worker 18 kB.
- A what-if takes 170 to 290 ms from `begin()` to `rollback()`, including `radius.cypher` and one `senders.cypher`
  per site that crosses 10.

## Routes

Hash routes, so a link survives reload and the back button works: `#/check/<domain>?add=<record>`,
`#/what-if/<record>?change=plus_one|nxdomain|add_vendor&to=<domain>&site=<seed>`, `#/findings`. Picking a site
replaces the entry instead of pushing one, so the back button leaves the what-if rather than stepping through sites.

## Hardening

- Every statement takes its values as parameters; the read path (`run`, named queries) runs with `readOnly: true`,
  which Relate enforces inside a transaction too. The worker answers only the methods in its `api` object.
- Typed names go through `src/domain.ts`: trim, lowercase, strip scheme, `user@`, path, port, trailing dot and
  `www.`, IDN to punycode, LDH labels, 63/253 length limits, IP addresses refused. Underscores are allowed in labels,
  unlike strict LDH, because `_spf.google.com` style names are the point of the What if view.
- The live resolver (`src/engine/spf.ts`) is bounded: depth 10, 100 names per check, 5 s per DoH request with one
  retry, duplicate and loop guards, and a cap of 2,000 include paths checked before anything is written to the graph
  (an include loop with fan-out would otherwise make the path queries explode). NXDOMAIN, no SPF, several SPF records,
  DoH errors, HTTP 429, bad JSON and offline each have their own message.
- `public/_headers` sets the CSP (`script-src 'self' 'wasm-unsafe-eval'`, `connect-src 'self' https://cloudflare-dns.com`,
  everything else `self` or `none`), `nosniff`, `no-referrer` and cache rules. The built app runs under it in
  `wrangler pages dev` with no console errors or warnings.
- No `dangerouslySetInnerHTML`; record text, including hostile TXT strings, renders as text.
- If `graph.json` is missing, live checks still work and the header and Findings say so.

## Where the app differs from the contract

- The snapshot comes from `graph.json`, not `store/zonefall.rl`: the WASM build cannot open `.rl` files.
- Live checks set `Org` to a two-label guess (three labels for `co.uk`-style suffixes) instead of the public suffix list.
  Snapshot rows keep the crawler's exact org.
- `radius.cypher` counts the record's own site when the record is itself a seed (`*0..10`), `top_vendors.cypher` does
  not (`*1..10`). So What if shows 303 sites reaching `sendgrid.net` where the list says 302.
