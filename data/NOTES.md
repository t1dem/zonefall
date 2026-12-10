# Notes from the core agent

For the web agent and the lead. Everything here was run on relate 1.6.0 (CLI and `relate-db` for Python).

## Files

- `store/zonefall.rl`: the persistent store, 1.1 MB, 8449 `Domain`, 5754 `Org`, 10018 `INCLUDES`/`REDIRECTS`.
  Built by `make build` from `data/crawl.jsonl`. A rebuild gives the same graph but not the same bytes.
- `data/graph.json`: the browser export, 3.5 MB, in the contract's shape. Copy it to `web/public/graph.json`
  (I don't write into `web/`).
  - `domains[]`: `name, seed, rank, status, spf, own_lookups, own_pos, all, redacted, org`. `own_pos` is
    `[]` when there is no record. `rank` is null for
    non-seeds, `spf` is null unless `status = 'spf'`, `org` is null for macro names and names under an unknown TLD.
  - `includes[]`: `from, to, pos, kind`, with `kind` either `include` or `redirect`. A redirect has
    `pos: null` and becomes a `REDIRECTS` relationship with no properties.
  - `generated` is the crawl start time, so the file only changes when the crawl does.
- `tests/golden/<query>.json`: `{query, params, rows}`, rows exactly as the CLI returns them in
  `--mode envelope`. The WASM build must return the same rows in the same order for the same params.
- `data/findings.json`, `data/FINDINGS.md`: the numbers.
- `data/crawl_meta.json`: Tranco list id `382KL`, resolvers, crawl time.

## Opening the store

The WASM build cannot open a `.rl` file: per the WebAssembly API page it opens only `:memory:` and
`opfs://` stores. So the browser loads `graph.json`. Use the load statements in `build/build_store.py`
(`SCHEMA`, `LOAD_ORGS`, `LOAD_DOMAINS`, `LOAD_INCLUDES`, `LOAD_REDIRECTS`), each with `$rows` bound to a
batch of 2000. That is how the `.rl` itself is built, so both graphs come from the same Cypher. A null
value in `CREATE (d:Domain {spf: row.spf})` leaves the property absent, which matches the store.

CLI:

```bash
relate --database store/zonefall.rl --read-only --mode envelope --max-rows 0 \
  --param 'name="github.com"' "$(cat queries/lookups.cypher)"
```

- JSON-quote every string parameter. A bare `--param name=1password.com` starts like a number and
  exits 2.
- Pass `--max-rows 0`: under an agent harness the CLI caps output at 100 rows.
- `RELATE_TELEMETRY=0` turns off the CLI's usage metrics (the Makefile sets it).
- A `.rl` file can't be opened read-only while a writer holds it. Don't run `make whatif` and a query
  at the same moment.

## Transactions that worked

CLI, piped script. `.begin` and `.rollback` are dot commands, each statement ends with `;`:

```bash
printf '.begin\nMATCH (d:Domain {name: $vendor}) SET d.own_lookups = d.own_lookups + 1;\n%s;\n.rollback\n' \
  "$(grep -v '^//' queries/over_limit.cypher)" \
  | relate query --database store/zonefall.rl --mode envelope --max-rows 0 --param 'vendor="sendgrid.net"'
```

Python (`build/whatif.py`): `conn.autocommit = False`, write, read `over_limit` and then `senders` for
each seed that crossed, `conn.rollback()`. It prints lines like
`github.com: mail sent through sendgrid.net needs 9 to 11 of 10 allowed lookups on this path`.
Both leave `store/zonefall.rl` byte-identical (sha256 checked before and after); the test suite checks
the Python path.

## Live checks in the browser

To write a live DoH result with the same schema, parse it the way `crawler/spf.py` does: join the
strings of one TXT answer with no space; a record is SPF when it is `v=spf1` or starts with `v=spf1 `;
`pos` is the 0-based index among the terms after `v=spf1` (split on any run of spaces);
`own_pos` lists the `a`, `mx`, `exists`, `ptr` terms; targets are lowercased with a trailing dot
removed; a target containing `%` is a `macro` node with no lookup of its own; a `redirect=` is dropped
when the record has an `all` term.

## Queries

All ten named queries run in under 0.2 s on the full store with the CLI, so nothing is precomputed.
Every query walks `[:INCLUDES|REDIRECTS*0..10]` and computes lookups on the fly; `findings.py` also
ranks every record by how many seeds a +1 would push past 10 lookups, in one statement (0.2 s).

## Deviations from the contract

- A `redirect=` in a record that also has an `all` term gets no `REDIRECTS` edge: RFC 7208 6.1 says the
  receiver ignores it, so it costs nothing.
- `pos` is the 0-based index of the term after `v=spf1`. For github.com, `sendgrid.net` is at 11, not
  the 7 of the contract's example.
- Org is the ICANN eTLD+1 (private suffixes like `github.io` are not used), and names under an unknown
  TLD get no Org.
- The crawler asks over TCP: UDP to 1.1.1.1 and 8.8.8.8 is blocked on the network it ran on.
