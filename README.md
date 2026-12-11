<div align="center">

# Zonefall

**An SPF record may spend 10 DNS lookups, and the vendors it includes spend some of them.<br>Zonefall shows which of the top 5,000 sites a change would push past 10, before it is published.**

[**Open the app**](https://zonefall.t1demdev.workers.dev) · [Watch the film (1:23)](https://youtu.be/2_bul5q5bGk) · [For judges](#for-judges) · [For coding agents](agent/README.md) · [What the snapshot shows](data/FINDINGS.md)

<img src="docs/img/devices.png" width="880" alt="Zonefall in a browser and on a phone. Browser: if spf.protection.outlook.com costs one more lookup, 60 more sites need more than 10. Phone: github.com needs 10 of 10 allowed lookups.">

</div>

| Add a sender | The top 5,000 | Inside an agent |
|---|---|---|
| <img src="docs/img/preview.png" width="240" alt="github.com now 10, after adding amazonses.com 11; ran as one Relate transaction, then rolled back"> | <img src="docs/img/findings.png" width="240" alt="Already over the limit: iiko.it 11, applovin.com 14, who.int 13, etsy.com 11 of 10"> | <img src="docs/img/hook.png" width="240" alt="An agent adds include:mailgun.org to dns/zone.tf; the hook answers 11 of 10 and exits 2"> |
| github.com needs 10 of 10. Adding Amazon SES last makes mail through it need 11. The change runs inside a Relate transaction and is rolled back. | 93 of the 3,733 sites that publish SPF already need more than 10, who.int and etsy.com among them. 314 need 9 or 10. | An agent adds a vendor to a zone file. The hook counts the record against the graph and sends the edit back at 11 of 10. |

<p align="center"><sub>Built with Claude Code, Devin, Codex and Antigravity for the Relate by Neo4j hackathon. Relate 1.6.0, DNS read on 2026-12-10.</sub></p>

## For judges

| Criterion | Where to look | Time |
|---|---|---|
| **Use of Relate and connected data** | [`queries/`](queries): variable-length paths in both directions, and the lookup count as a count of paths. The what-if is a transaction that is rolled back: [`build/whatif.py`](build/whatif.py), [`web/src/engine/worker.ts`](web/src/engine/worker.ts), [`agent/zonefall_mcp.py`](agent/zonefall_mcp.py). One store, [`store/zonefall.rl`](store/zonefall.rl), read by the CLI, the browser and the agent | 2 min |
| **Works end to end** | [The app](https://zonefall.t1demdev.workers.dev), steps below. Or `make setup test` (14 tests, one of them a plain Python walk that must agree with the graph on all 3,733 sites) and `cd web && npm test` (23 tests, including WASM rows equal to CLI rows for every named query) | 1 min |
| **Usefulness** | Type your own domain: it is read live through DNS over HTTPS and counted in the same graph. For agents there is an MCP server and a hook that blocks an edit past 10; [agent/RESULTS.md](agent/RESULTS.md) has the measured runs. The reverse view tells a mail vendor whom a record change would reach | 2 min |
| **Docs and reproducibility** | [data/FINDINGS.md](data/FINDINGS.md) with the `dig` commands behind six findings, [docs/MODEL.md](docs/MODEL.md) (schema and counting rule), [docs/RELATE.md](docs/RELATE.md). A fresh clone sets up and tests in under a minute, then runs offline except the crawl | 1 min |
| **Originality** | A change that has not happened yet, run against the graph of every site that would feel it. [Earlier work](#earlier-work) measures the limit; none of it previews a change | |

A minute in the app:

1. **Check** `github.com`. It needs 10 of 10 lookups, and the tree shows 2 of them inside vendors' records.
2. Under the result, **Preview adding a sender**: `amazonses.com`. The meter goes from 10 to 11, and the
   panel shows the transaction with a SHA-256 of the graph before, inside and after.
3. **What if**: `spf.protection.outlook.com`, "One more lookup". One column per site that evaluates the
   record, 760 in all. 60 more sites cross 10 (32 were past it, 92 after). For 46 of them the sender that
   goes past 10 is listed after Microsoft's record. Select github.com to see SendGrid now needing
   10 to 11.
4. Open any `Cypher` line under a panel: the query file, its parameters, the plan Relate ran with rows per
   operator, and the time.

## What the snapshot shows

Tranco list `382KL`, DNS read on 2026-12-10. Full numbers in [data/FINDINGS.md](data/FINDINGS.md).

- 3,733 of the 5,000 sites publish an SPF record.
- 93 need more than 10 lookups when read to the end, among them who.int (13) and etsy.com (11). For 51
  of them at least one sender path needs more than 10 on every check.
- 314 need 9 or 10.
- 1,131 sites evaluate `_spf.google.com`, 760 `spf.protection.outlook.com`, 561 `amazonses.com`.
- One more lookup in `spf.protection.outlook.com` would take 60 more sites past 10, github.com and
  intuit.com among them. For 46 of the 60 the sender path that goes past 10 is a sender listed after
  Microsoft. For github.com that sender is SendGrid.
- 126 of the 760 sites that evaluate Microsoft's record never name it: it arrives inside another record
  they include. For `amazonses.com` it is 97 of 561, forter.com through `_spf.atlassian.net`.
- Ranked by operator instead of by record, `hubspotemail.net` is seventh with 237 sites. It publishes 225
  records, one per customer, so no single one of them makes the top 100.
- 14 include targets do not exist. None of them can be registered by a third party, so there was nothing
  to withhold.

DNS moves. `make recrawl drift` reads the same sites again and asks both crawls the same query. Between
02:20 and 05:29 UTC on 10 December, 15 records changed their text, 13 of them vendor records, and 2 sites
needed a different number of lookups without touching their own record: ecwid.com went from 4 to 6 when
the record its SPF host publishes for it changed. [data/DRIFT.md](data/DRIFT.md) lists every crawl.

## For coding agents

[`agent/`](agent) has an MCP server with two tools, `query` (any named query) and `whatif` (the
transaction with rollback), a skill file that tells an agent to consult it before editing an SPF record,
and a hook for Claude Code and Codex. After every edit the hook counts the SPF records in the file against
the store and blocks one that needs more than 10. Setup for Claude Code, Codex and Antigravity takes one or
two commands: [agent/README.md](agent/README.md).

We ran the same agent (Claude Sonnet 5.5) with and without these tools, on tasks sealed before any run
([agent/RESULTS.md](agent/RESULTS.md)):

- Given the snapshot and the counting rules, it answered 28 of 28 questions either way. The graph does
  not improve an agent's arithmetic.
- Given a plain ticket ("add this vendor to our SPF record") and no rule, it wrote a record past the limit
  in all 4 cases where the change was unsafe and it edited the file, once without a warning. With one
  sentence stating the rule, or with Zonefall, all 7 unsafe changes were held. The Zonefall runs were
  faster and cheaper than the runs given only the rule (median 11 s against 19 s), which walked the
  includes with `dig`.
- The graph only helps when the model decides to ask, so we added the hook. In a follow-up run an agent
  with no rule and no tools wrote a record past 10 three times; the hook caught each one and the agent
  fixed the file.

## Run it

Needs Python 3.10 or newer, Node 22.18 or newer, `make` and `curl`. The app, the CLI and the tests need no
API keys. The agent benchmark runs Claude Code.

```bash
make setup test              # installs Relate and runs the tests against the committed store
make query Q=lookups NAME=github.com
make whatif VENDOR=sendgrid.net

cd web && npm install && npm run dev     # the app, Relate WASM in your browser tab
```

`store/zonefall.rl` is committed, so the Relate CLI can open it right away:

```bash
relate --database store/zonefall.rl --read-only --param 'name="github.com"' "$(cat queries/lookups.cypher)"
```

To rebuild the data:

```bash
make crawl     # Tranco top 5,000, about 9,000 DNS queries, under a minute
make build     # store, browser export, golden rows, findings
```

`make crawl` needs the network; everything else runs offline from `data/crawl.jsonl`. DNS moves, so a new
crawl shifts some counts by one or two. A rebuild gives the same graph in a store file with different
bytes, so `git status` shows `store/zonefall.rl` as modified after `make build`.

## How it works

<picture>
  <source media="(prefers-color-scheme: dark)" srcset="docs/img/flow-dark.svg">
  <img src="docs/img/flow-light.svg" width="880" alt="Tranco top 5,000, read through DNS, goes into one Relate graph of 8,449 records and 10,018 includes. The terminal, the browser and coding agents read it with the same queries. A what-if changes the graph, reads it and rolls back.">
</picture>

A domain's SPF record lists who may send mail in its name. A receiver checking it may spend 10 DNS
lookups ([RFC 7208, 4.6.4](https://datatracker.ietf.org/doc/html/rfc7208#section-4.6.4)); past that the
check returns `permerror`. The list is nested: `github.com` writes 8 includes, two of those vendors include
more names, and the record needs 10 of 10 lookups read to the end. GitHub controls 8 of them.

A flat SPF checker counts one domain. Asking which sites a vendor's change reaches means walking the
includes backwards across thousands of sites at once, which is what the graph is for.

Who it is for: a domain owner about to add a sender, a mail vendor about to change its own record, and a
team whose DNS files are edited by coding agents.

Relate runs in single-file mode. The graph holds `Domain` nodes (one per name asked for SPF, with the
record and its own `a`, `mx`, `exists` and `ptr` lookups), `INCLUDES` and `REDIRECTS` edges between them,
and the `Org` that operates each one ([docs/MODEL.md](docs/MODEL.md)). One committed file means a fresh
clone answers queries with no import step, and the CLI, the Python MCP server and the tests open the same
store. The browser reads the same graph from `data/graph.json`, because the WASM build of 1.6.0 cannot
open a `.rl` file yet.

| | |
|---|---|
| One file | `store/zonefall.rl`, 1.1 MB, built by `make build` from `data/crawl.jsonl`. |
| One set of queries | The 17 files in [`queries/`](queries) run unchanged in the CLI, in the browser (Relate WASM) and in the agent's MCP server. `web/test/parity.test.ts` asserts the browser returns the CLI's rows. |
| Paths in both directions | The lookup count is a count of paths, because a record reached twice is evaluated twice. The reverse radius walks the same edges backwards from a vendor record to every site. |
| Transactions | A what-if is `begin`, one write, the same read queries, `rollback`. The app shows a SHA-256 of the graph before, inside and after; `make whatif` checks the store file is byte-identical. |

The lookup count for one domain, [`queries/lookups.cypher`](queries/lookups.cypher):

```cypher
MATCH p = (root:Domain {name: $name})-[:INCLUDES|REDIRECTS*0..10]->(t:Domain)
WITH root, count(p) - 1 + sum(t.own_lookups) AS lookups
RETURN root.name AS name, lookups,
       CASE WHEN lookups > 10 THEN 'PERMERROR' WHEN lookups >= 9 THEN 'EDGE' ELSE 'OK' END AS verdict
```

Which sites cross 10 if a vendor record costs one more lookup,
[`queries/breaks_if_plus_one.cypher`](queries/breaks_if_plus_one.cypher):

```cypher
MATCH (:Domain {name: $name})<-[:INCLUDES|REDIRECTS*0..10]-(s:Domain {seed: true})
WITH s, count(*) AS visits
MATCH p = (s)-[:INCLUDES|REDIRECTS*0..10]->(t:Domain)
WITH s, visits, count(p) - 1 + sum(t.own_lookups) AS lookups
WHERE lookups <= 10 AND lookups + visits > 10
RETURN s.name AS seed, s.rank AS rank, lookups, lookups + visits AS after
ORDER BY rank
```

The transactional what-if and this read-only query must name the same sites; the app and
`tests/test_whatif.py` both check that they do. The count itself is checked against a walk in plain
Python with no Relate in it, and the two agree on all 3,733 sites (`tests/test_oracle.py`).

## What we ran into with Relate

| What happened | What Zonefall does | Where |
|---|---|---|
| The WASM build of 1.6.0 opens `:memory:` and `opfs://` stores but not a `.rl` file | The browser loads `data/graph.json` with three `UNWIND` statements in 0.9 s. Opening a bundle from bytes is merged upstream ([relate#1382](https://github.com/relatedb/relate/issues/1382)) | [`web/src/engine/writes.ts`](web/src/engine/writes.ts) |
| `BEGIN` as Cypher is a syntax error in WASM, and the reference lists explicit transactions as absent, yet `db.begin()` and `db.rollback()` work | The what-if uses the API calls | [`web/src/engine/worker.ts`](web/src/engine/worker.ts) |
| A failing statement fails the whole transaction, and only `rollback()` clears it | The write and the reads sit in `try { ... } finally { db.rollback() }` | [`web/src/engine/worker.ts`](web/src/engine/worker.ts) |
| `plan` in the WASM envelope is null for a plain statement | Every named query runs with `PROFILE`, about 1 ms more, and the app shows the plan next to the result | [`web/src/engine/worker.ts`](web/src/engine/worker.ts) |
| A trailing `;` makes a second, empty statement | The app strips it from the query files | [`web/src/engine/worker.ts`](web/src/engine/worker.ts) |
| Under an agent harness the CLI caps output at 100 rows, and `--param name=1password.com` starts like a number and exits 2 | `--max-rows 0`, and string parameters quoted as JSON | [`build/cli.py`](build/cli.py) |
| `relate serve --mcp` runs one statement per call, so it cannot write, read and roll back, and while it runs it holds the store | A small MCP server over the Python package that opens the store per call | [`agent/zonefall_mcp.py`](agent/zonefall_mcp.py) |

The rest, with load timings and CLI notes: [docs/RELATE.md](docs/RELATE.md).

## Limits

- Zonefall counts the SPF check and says nothing about delivery. What a receiver does with `permerror` is
  its own decision; DMARC counts it as an SPF failure, and DKIM can still carry the message.
- Evaluation stops at the first sender that matches, so mail from a sender listed early can pass while a
  later one cannot. Zonefall reports each sender path with a range, for example "mail through sendgrid.net
  needs 9 to 11 of 10 allowed lookups on this path" ([`queries/senders.cypher`](queries/senders.cypher)).
- Not modelled: the limit of 10 names per `mx` term, the limit of 2 void lookups, and macro targets
  (`%{...}`), which cost one lookup and are opaque below that.
- Paths are followed 10 includes deep, the deepest chain in the snapshot. The snapshot has no include
  loops; a live check that finds one reports the loop instead of a count.
- The snapshot is DNS from 2026-12-10, not today's. Checks of a domain you type read DNS now.

## Earlier work

The 10-lookup limit and the concentration of SPF includes in a few providers are well studied:
[Lazy Gatekeepers](https://doi.org/10.1145/3618257.3624827) (IMC 2023),
[SPF Beyond the Standard](https://www.usenix.org/system/files/usenixsecurity24-ashiq.pdf) (USENIX Security
2024) and [BreakSPF](https://www.ndss-symposium.org/wp-content/uploads/2024-113-paper.pdf) (NDSS 2024)
measure it on millions of domains, and checkers such as dmarcian's SPF Surveyor count nested lookups for
one domain. Zonefall adds the part between them: a change that has not happened yet, run against the graph
of everyone who would feel it, with the path to each.

## Layout

```
crawler/   Tranco list -> DNS -> data/crawl.jsonl
build/     crawl.jsonl -> store/zonefall.rl, browser export, golden rows, findings, what-if, drift
queries/   the named Cypher, shared by CLI, browser and agent
store/     zonefall.rl
web/       the app: Vite, React, Relate WASM in a worker
agent/     MCP server, skill, hook, benchmark
tests/     parser, lookup rule, rollback, golden rows
docs/      MODEL.md: schema, counting rule, wording; RELATE.md: notes on Relate 1.6
```

MIT license.
