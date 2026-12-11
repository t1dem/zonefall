# Zonefall

Preview what an SPF change does before it is published: yours, or a vendor's that you do not control.

![What if spf.protection.outlook.com costs one more lookup: 60 more sites cross 10 lookups, and for 46 of them the sender that goes past 10 is a different one, listed after it](docs/img/what-if.png)

A domain's SPF record lists who may send mail in its name. A receiver checking it may spend 10 DNS
lookups ([RFC 7208, 4.6.4](https://datatracker.ietf.org/doc/html/rfc7208#section-4.6.4)); past that
the check returns `permerror`. The list is nested. `github.com` writes 8 includes, two of those
vendors include more names, and the record needs 10 of 10 lookups when read to the end. GitHub
controls 8 of them.

Zonefall holds the SPF include trees of the Tranco top 5,000 sites as one graph in
[Relate](https://relatedb.ai), 8,449 records and 10,018 includes, and answers three questions:

1. **Check a domain.** How many lookups does it need, through which chain, and for which sender?
2. **Reverse radius.** If this vendor record changes, which sites does it reach?
3. **What if.** Apply a change inside a transaction, read which sender paths go past 10, roll back.

A flat SPF checker answers the first. The other two walk the includes backwards across thousands of
sites at once, and that is what the graph is for.

## Run it

Needs Python 3.10 or newer, Node 22.18 or newer, `make` and `curl`. No API keys, no accounts.

```bash
make setup test              # installs Relate and runs the tests against the committed store
make query Q=lookups NAME=github.com
make whatif VENDOR=sendgrid.net

cd web && npm install && npm run dev     # the app, Relate WASM in your browser tab
```

`store/zonefall.rl` is committed, so the first thing a judge can do is open it:

```bash
relate --database store/zonefall.rl --read-only --param 'name="github.com"' "$(cat queries/lookups.cypher)"
```

[JUDGES.md](JUDGES.md) is a one-minute path through the app and maps the judging criteria to files.

## What Relate does here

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

The transactional what-if and this read-only query must name the same sites. The app and
`tests/test_whatif.py` both check that they do. The count itself is checked against a walk written
in plain Python with no Relate in it: the two agree on all 3,733 sites (`tests/test_oracle.py`).

## What the snapshot shows

DNS read on 2026-12-10 for Tranco list `382KL`. Full numbers, and six findings re-checked by hand with
`dig`, are in [data/FINDINGS.md](data/FINDINGS.md).

- 3,733 of the 5,000 sites publish an SPF record.
- 93 need more than 10 lookups when read to the end, among them who.int (13) and etsy.com (11).
  For 51 of them at least one sender path needs more than 10 on every check.
- 314 sit at 9 or 10.
- 1,131 sites evaluate `_spf.google.com`, 760 `spf.protection.outlook.com`, 561 `amazonses.com`.
- One more lookup in `spf.protection.outlook.com` would take 60 more sites past 10 (32 are past it
  already), github.com and intuit.com among them. For 46 of the 60 the sender path that goes past 10
  is not Microsoft's: it is a sender listed after it. For github.com that sender is SendGrid.
- 126 of the 760 sites that evaluate Microsoft's record never name it; it arrives inside another
  record they include. For `amazonses.com` it is 97 of 561, forter.com through `_spf.atlassian.net`.
- Ranked by operator instead of by record, `hubspotemail.net` is seventh with 237 sites. It publishes
  225 records, one per customer, so no single record of it makes the top 100.
- 14 include targets do not exist. None of them can be registered by a third party, so there was
  nothing to withhold.

## DNS moves

`make recrawl drift` reads the same sites again, loads each crawl into its own in-memory Relate graph
and asks both the same query. Between 02:20 and 05:29 UTC on 10 December, 15 records changed their
text, 13 of them vendor records, and 2 sites needed a different number of lookups without touching
their own record: ecwid.com went from 4 to 6 when the record its SPF host publishes for it changed.
[data/DRIFT.md](data/DRIFT.md) lists every crawl since the first.

## What the count means

Evaluation runs left to right and stops at the first sender that matches. Mail from a sender listed
early is checked with fewer lookups and can pass while a later one cannot. So Zonefall reports each
sender path with a range, [`queries/senders.cypher`](queries/senders.cypher): "mail through
sendgrid.net needs 9 to 11 of 10 allowed lookups on this path".

It measures the SPF check and says nothing about delivery. What a receiver does with `permerror` is
its own decision; DMARC counts it as an SPF failure, and DKIM can still carry the message.

Not modelled: the separate limit of 10 names per `mx` term, the limit of 2 void lookups, and macro
targets (`%{...}`), which cost one lookup and are opaque below that. Paths are followed 10 includes
deep, the deepest chain in the snapshot. The snapshot has no include loops; a live check that finds
one reports the loop instead of a count.

## For coding agents

[`agent/`](agent) has an MCP server with two tools, `query` (any named query) and `whatif` (the
transaction with rollback), and a skill file that tells an agent to consult it before editing an SPF
record. It can be added to Claude Code, Codex and Antigravity; setup takes one or two commands, see
[agent/README.md](agent/README.md).

We ran the same agent (Claude Sonnet 5.5) with and without these tools, on tasks sealed before any
run. Given the snapshot and the counting rules, it answered 28 of 28 questions either way: the graph
does not improve an agent's arithmetic. Given a plain ticket ("add this vendor to our SPF record")
and no rule, it wrote a record past the limit in all 4 cases where the change was unsafe and it
edited the file, once without a warning. With one sentence stating the rule, or with Zonefall, all 7
unsafe changes were held, and the Zonefall runs were faster and cheaper than counting with `dig`.
The benchmark also caught Zonefall leaving out a fact that mattered (the site already authorised the
vendor inside another include); the tool reports it now. Method, tables, transcripts and limits are
in [agent/RESULTS.md](agent/RESULTS.md).

Round 2 showed that the graph only helps when the model decides to ask. So there is also a hook
for Claude Code and Codex, [agent/spf_hook.py](agent/spf_hook.py): after every edit it counts the SPF records in the
file against the store and blocks one that needs more than 10. In a follow-up run, designed after
round 2, an agent with no rule and no tools wrote a record past 10 three times; the hook caught each
one and the agent fixed the file.

## Reproduce the data

```bash
make crawl     # Tranco top 5,000, about 9,000 DNS queries, under a minute
make build     # store, browser export, golden rows, findings
```

`make crawl` needs the network; everything else runs offline from `data/crawl.jsonl`. DNS moves, so a
new crawl shifts some counts by one or two. A rebuild gives the same graph in a store file with
different bytes, so `git status` shows `store/zonefall.rl` as modified after `make build`.

## Earlier work

The 10-lookup limit and the concentration of SPF includes in a few providers are well studied:
[Lazy Gatekeepers](https://doi.org/10.1145/3618257.3624827) (IMC 2023),
[SPF Beyond the Standard](https://www.usenix.org/system/files/usenixsecurity24-ashiq.pdf) (USENIX
Security 2024) and [BreakSPF](https://www.ndss-symposium.org/wp-content/uploads/2024-113-paper.pdf)
(NDSS 2024) measure it on millions of domains, and checkers such as dmarcian's SPF Surveyor count
nested lookups for one domain. Zonefall adds the part between them: a change that has not happened
yet, run against the graph of everyone who would feel it, with the path to each.

## Layout

```
crawler/   Tranco list -> DNS -> data/crawl.jsonl
build/     crawl.jsonl -> store/zonefall.rl, browser export, golden rows, findings, what-if, drift
queries/   the named Cypher, shared by CLI, browser and agent
store/     zonefall.rl
web/       the app: Vite, React, Relate WASM in a worker
agent/     MCP server, skill, benchmark
tests/     parser, lookup rule, rollback, golden rows
docs/      MODEL.md: schema, counting rule, wording; RELATE.md: notes on Relate 1.6
```

MIT license.
