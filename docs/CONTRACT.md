# Zonefall: build contract

This file is the shared contract between the people and agents building Zonefall.
If you need to change it, change it here first and say so in your report.

## What Zonefall is

A domain's SPF record lists who may send mail in its name. Receivers stop after
10 DNS lookups (RFC 7208 section 4.6.4); past that the record is a PermError and
mail starts failing DMARC. The list is nested: a domain includes vendors, vendors
include other names, and the domain owner controls none of that.

Zonefall is a graph of those includes for the top sites on the web. It answers
three questions:

1. **Check a domain.** How many lookups does this domain really spend, through
   which chain, and does any chain end in a name that no longer exists?
2. **Reverse radius.** If this vendor record changes, whose mail breaks?
3. **What if.** Apply a change (a vendor adds one lookup, I add a vendor, a name
   expires) inside a transaction, read the damage, roll back.

Question 1 a flat checker can do. Questions 2 and 3 need the graph: they walk
the includes backwards across thousands of domains at once.

It is an entry for the Relate by Neo4j hackathon (theme "Context, connected").
Judging: use of Relate and connected data 30, works end to end 25, usefulness 20,
docs and reproducibility 15, originality 10. Judges must be able to run it, and
the repo must contain an openable persistent Relate store.

## Graph schema

```
(:Domain {
  name: STRING,          // lowercase DNS name that was asked for an SPF record, unique
  seed: BOOLEAN,         // true for a site from the ranked list, false for a name only reached through includes
  rank: INTEGER,         // Tranco rank, seeds only
  status: STRING,        // 'spf' | 'no_spf' | 'nxdomain' | 'error' | 'macro'
  spf: STRING,           // raw record text, when status = 'spf'
  own_lookups: INTEGER,  // lookup-costing terms in this record other than include/redirect: a, mx, exists, ptr
  own_pos: LIST<INTEGER>,// positions of those terms in the record, size = own_lookups
  all: STRING,           // qualifier of the all term: '-', '~', '?', '+', or '' when absent
  redacted: BOOLEAN      // true when the name is withheld, see Responsible disclosure
})
(:Org {name: STRING})    // registrable domain (eTLD+1) that operates a Domain, e.g. 'sendgrid.net'

(:Domain)-[:INCLUDES {pos: INTEGER}]->(:Domain)   // include: term, pos = index in the record
(:Domain)-[:REDIRECTS]->(:Domain)                 // redirect= modifier
(:Domain)-[:OPERATED_BY]->(:Org)
```

Constraint: `Domain.name` unique, `Org.name` unique.

`status` meanings:
- `spf`: the name has exactly one `v=spf1` TXT record.
- `no_spf`: the name resolves but has no SPF record. As an include target this is a PermError.
- `nxdomain`: the name does not exist. As an include target this is a dangling include.
- `error`: DNS failed (SERVFAIL, timeout after retries) or several SPF records exist.
- `macro`: the include or redirect target contains an SPF macro (`%{...}`) and cannot be resolved offline.
  It costs one lookup and has no outgoing edges.

## Lookup count

SPF evaluation is a tree walk. A record reached by two different paths is evaluated twice.
So the cost of a root is: one lookup per include or redirect edge on every path, plus the
`own_lookups` of every record on every path.

```cypher
MATCH p = (root:Domain {name: $name})-[:INCLUDES|REDIRECTS*0..10]->(t:Domain)
RETURN count(p) - 1 + sum(t.own_lookups) AS lookups
```

Verdicts: `lookups > 10` is `PERMERROR`, `9..10` is `EDGE`, otherwise `OK`.
Checked by hand on 2026-12-10: `github.com` lists 8 includes and costs 10
(`_spf.salesforce.com` adds an `exists:`, `sendgrid.net` adds `include:ab.sendgrid.net`).

Known limits, to state in the README rather than hide: we do not model the separate
limit of 10 names per `mx` term or the 2 void lookups limit, and macro targets are opaque.

## What the count means, and what we may claim

Evaluation runs left to right and stops at the first match (RFC 7208 section 4.6.4 limits
the terms evaluated during one check). So the total above is the cost of a check that
matches nothing or matches last. Mail from a sender listed early is checked with fewer
lookups and can still pass. Crossing 10 gives `permerror` for that check; what happens to
the message is the receiver's decision (DMARC treats it as an SPF failure, DKIM may still
carry the message).

That makes the honest unit a sender path, not a whole domain:

- `Domain.own_pos: LIST<INTEGER>` holds the positions of the a, mx, exists and ptr terms
  in the record (`own_lookups` is its size). `INCLUDES.pos` already holds include positions.
- `senders.cypher` (`$name`): for each direct include of the domain, in record order,
  `min_lookups` = lookups spent before this include plus one (the include itself), and
  `max_lookups` = lookups spent once this include has been fully evaluated.
  `min_lookups > 10`: this sender's mail always hits permerror. `max_lookups > 10`: it can.
- The what-if reports sender paths: "after this change, mail sent through X for site Y
  needs 11 of 10 allowed lookups".

Wording rules for UI, README and video. Say "needs N of 10 allowed lookups on this path"
and "returns permerror". Do not say a site's mail "breaks", "stops" or "goes to spam":
we measure the SPF check, not delivery.

## Product framing

Zonefall previews the consequences of an SPF change before it is published: mine, or a
vendor's that I do not control. The crawl of the top sites is the real data that makes the
reverse walk meaningful; it is not presented as a census of broken mail.

## Named queries

Files in `queries/*.cypher`, one statement per file, parameters as `$name`.
The web app, the CLI and the agent all run these same files; nobody keeps a private copy.
A test asserts that the browser (WASM) and the CLI return the same rows.

- `lookups.cypher` (`$name`): lookup count and verdict for one domain.
- `tree.cypher` (`$name`): every include path from the domain, for drawing the tree.
- `dangling.cypher` (`$name`): paths from the domain that end in `nxdomain` or `no_spf`.
- `radius.cypher` (`$name`): seeds that reach this record, with their current lookup count.
- `breaks_if_plus_one.cypher` (`$name`): seeds that would cross 10 if this record cost one more lookup.
  Read-only form of the what-if; the transactional form mutates and rolls back and must agree with it.
- `top_vendors.cypher`: records ranked by how many seeds reach them.
- `senders.cypher` (`$name`): per-sender lookup range, see "What the count means".
- `over_limit.cypher`, `on_edge.cypher`: seeds already over 10, seeds at 9 or 10.
- `stats.cypher`: totals for the findings page.
- `dangling_from_seeds.cypher`: sites that reach a missing or SPF-less name, with the path.
- `worst_plus_one.cypher`: the single one-lookup changes that push the most sites past 10.
- `deepest_chains.cypher` (`$depth`): include chains of that many hops.
- `paths.cypher` (`$seed`, `$name`): every path from a site to a record.

## What-if is a real transaction

```
BEGIN
  MATCH (d:Domain {name: $vendor}) SET d.own_lookups = d.own_lookups + 1
  <over_limit.cypher>            // read the damage
ROLLBACK
```

Other scenarios: add `(me)-[:INCLUDES]->(vendor)`, set a record to `nxdomain`.
The canonical store must be byte-identical before and after.

## Files and owners

```
crawler/        Python: Tranco list -> DNS -> data/crawl.jsonl            core agent
build/          crawl.jsonl -> store/zonefall.rl, plus web export         core agent
queries/        named Cypher                                             core agent
store/          zonefall.rl, the committed persistent store               core agent
data/           crawl snapshot, findings.json, export for the browser     core agent
tests/          query and parity tests                                    core agent
web/            Vite + TypeScript app, Relate WASM in a worker            web agent
agent/          MCP setup, agent skill, with/without graph benchmark      later
docs/           this contract, notes                                      lead
README.md, JUDGES.md                                                      lead, at the end
```

## Browser data

The browser must run the same graph in Relate WASM (`@relate/relate-wasm`, 1.6.0).
Preferred: open `store/zonefall.rl` bytes directly. If the WASM build cannot open a
`.rl` file, the build step also writes `web/public/graph.json`:

```json
{ "generated": "2026-12-10T00:00:00Z",
  "domains":  [{"name":"github.com","seed":true,"rank":30,"status":"spf","spf":"v=spf1 ...","own_lookups":0,"all":"~","redacted":false,"org":"github.com"}],
  "includes": [{"from":"github.com","to":"sendgrid.net","pos":7,"kind":"include"}] }
```

and the web app loads it into an in-memory `RelateDb` with batched `UNWIND`.
Live checks of a domain that is not in the snapshot use Cloudflare DNS over HTTPS
(`https://cloudflare-dns.com/dns-query?name=X&type=TXT`, `accept: application/dns-json`),
write the result into the in-browser graph with the same schema, then run the same named queries.

## Responsible disclosure

A dangling include whose registrable domain is unregistered can be taken over by
registering it. We do not publish those names. For such a target, store
`name = 'redacted-' + first 8 hex of sha256(name)`, `redacted = true`, and keep the
real name only in a git-ignored local file. Dangling targets where only a subdomain
is missing under a registered domain are shown as is.

## Conventions

- Everything in the repo is English: code, comments, commits, docs, UI copy.
- Conventional commit subjects (`feat:`, `fix:`, `docs:`, `test:`, `chore:`), small commits, local only. Do not push, do not create a remote.
- Commit only paths you own, with explicit `git add <paths>`. Another agent commits in the same checkout; if the index is locked, wait and retry.
- No API keys anywhere in the main path. No mock data in what ships: fixtures only in tests.
- Keep it simple. No feature that is not in this contract without asking the lead.

## Code quality

The owner reads this code and so do the judges. Write the smallest code that does the job well.

- A simple thing stays simple. No function, module or class larger than its job; no layers, registries,
  plugin points, config systems or generic helpers for a case that occurs once.
- No speculative features, flags or options. If the contract does not ask for it, it does not exist.
- Tests are few and each one earns its place: one test per behavior that could really break
  (the lookup rule, the rollback, WASM and CLI agreeing). Not a suite per function, no tests of
  trivial getters, no parameter grids that restate the same case.
- Prefer deleting to adding. Before committing, reread the diff and cut what a careful reviewer
  would call padding: dead code, duplicated logic, defensive checks for things that cannot happen,
  comments that restate the code.
- Clear names, short files, obvious data flow. Someone new should understand a file in one read.
