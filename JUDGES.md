# For judges

## One minute in the app

`cd web && npm install && npm run dev`, then:

1. **Check**: type `github.com`. It needs 10 of 10 lookups; the tree shows that 2 of them sit inside
   vendors' records. Type your own domain: it is resolved live through DNS over HTTPS and written into
   the same in-browser graph.
2. Under the result, **Preview adding a sender**: `amazonses.com`. The meter goes from 10 to 11, mail
   through Amazon SES would need 11 of 10 allowed lookups, and the panel shows the transaction that
   produced it with the graph fingerprint before, inside and after.
3. **What if**: pick `spf.protection.outlook.com`, "It costs one more lookup". 760 columns, one per
   site that evaluates the record; 60 more cross the line at 10 (32 were past it, 92 after). For 46 of
   them the sender that goes past 10 is not Microsoft. Select github.com: the path to the record, and
   SendGrid, listed after it, now needing 10 to 11.
4. Open any `Cypher` line under a panel: the query file, its parameters, the plan Relate ran with
   rows per operator, and the time.

## One minute in the terminal

```bash
make setup test
make query Q=senders NAME=github.com
make whatif VENDOR=spf.protection.outlook.com
```

## Criteria

| Criterion | Where to look |
|---|---|
| Use of Relate and connected data | [`queries/`](queries): variable-length paths in both directions; path counting as the lookup rule. What-if as a rolled-back transaction: [`build/whatif.py`](build/whatif.py), [`web/src/engine/worker.ts`](web/src/engine/worker.ts), [`agent/zonefall_mcp.py`](agent/zonefall_mcp.py). The persistent store: [`store/zonefall.rl`](store/zonefall.rl). |
| Works end to end | Crawl, build, CLI, browser and agent run from one command each. `make test` (10 tests, one of them an independent Python walk that must agree with the graph on all 3,733 sites), `cd web && npm test` (23 tests, including WASM rows equal to CLI rows for every named query). |
| Usefulness | Anyone who edits an SPF record, by hand or through an agent, sees the lookup budget per sender before publishing. For agents there is an MCP server and a hook that blocks an edit past 10 ([agent/RESULTS.md](agent/RESULTS.md) has the measured runs). The reverse view tells a mail vendor who a record change would reach. |
| Docs and reproducibility | This file, [README.md](README.md), [data/FINDINGS.md](data/FINDINGS.md) with the `dig` commands behind six findings, [docs/MODEL.md](docs/MODEL.md) (schema and counting rule), [docs/RELATE.md](docs/RELATE.md) (notes on Relate 1.6). No keys. A fresh clone sets up and tests in under a minute; after that everything but the crawl runs offline. |
| Originality | A change that has not happened yet, evaluated against the graph of every site that would feel it. Earlier work is listed in the README. |

## What we are not claiming

- That mail stops. We count the SPF check; delivery is the receiver's decision.
- That the snapshot is today's DNS. It was read on 2026-12-10; live checks in the app read DNS now.
- That the graph makes an agent smarter at arithmetic. See [agent/RESULTS.md](agent/RESULTS.md) for
  what the benchmark did and did not show.
