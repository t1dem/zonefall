# Zonefall: the model

What the graph holds, how a lookup count is defined, and what Zonefall will and will not say.

## Graph

```
(:Domain {
  name: STRING,           // lowercase DNS name that was asked for an SPF record, unique
  seed: BOOLEAN,          // true for a ranked site, false for a name reached only through includes
  rank: INTEGER,          // Tranco rank, ranked sites only
  status: STRING,         // 'spf' | 'no_spf' | 'nxdomain' | 'error' | 'macro'
  spf: STRING,            // the record text, when status = 'spf'
  own_lookups: INTEGER,   // a, mx, exists and ptr terms in this record
  own_pos: LIST<INTEGER>, // their positions in the record, size = own_lookups
  all: STRING,            // qualifier of the all term: '-', '~', '?', '+', or '' when absent
  redacted: BOOLEAN       // see Disclosure
})
(:Org {name: STRING})     // registrable domain (eTLD+1) that operates a Domain, e.g. 'sendgrid.net'

(:Domain)-[:INCLUDES {pos: INTEGER}]->(:Domain)   // include: term; pos = index of the term after v=spf1
(:Domain)-[:REDIRECTS]->(:Domain)                 // redirect= modifier, only when the record has no all term
(:Domain)-[:OPERATED_BY]->(:Org)
```

`Domain.name` and `Org.name` are unique; `Domain.seed` is indexed.

Status:

- `spf`: the name has exactly one `v=spf1` TXT record.
- `no_spf`: the name resolves and has no SPF record. Reached through an include, the check returns permerror.
- `nxdomain`: the name does not exist. Reached through an include, the check returns permerror.
- `error`: DNS failed after retries, or the name has several SPF records (itself a permerror).
- `macro`: the include or redirect target contains an SPF macro (`%{...}`) and cannot be resolved
  without a message. It costs one lookup and has no outgoing edges.

A record is read up to its first `all` term (RFC 7208, 5.1); terms after it are never tested.

## Lookup count

SPF evaluation is a tree walk, and a record reached by two paths is evaluated twice. The cost of a
domain read to the end is one lookup per include or redirect edge on every path, plus the
`own_lookups` of every record on every path:

```cypher
MATCH p = (root:Domain {name: $name})-[:INCLUDES|REDIRECTS*0..10]->(t:Domain)
RETURN count(p) - 1 + sum(t.own_lookups) AS lookups
```

More than 10 is `PERMERROR`, 9 or 10 is `EDGE`, less is `OK`. A tree that reaches a `no_spf` or
`nxdomain` target is `PERMERROR` whatever its count.

`tests/test_oracle.py` checks this count against a walk written in plain Python (`agent/truth.py`)
for every ranked site with an SPF record.

## Sender paths

Evaluation runs left to right and stops at the first match (RFC 7208, 4.6.4, limits the terms
evaluated during one check). The total above is the cost of a check that matches nothing or matches
last. Mail from a sender listed early is checked with fewer lookups.

So the unit Zonefall reports is a sender path, one direct include of the domain
(`queries/senders.cypher`):

- `min_lookups`: lookups spent before this include, plus one for the include itself.
- `max_lookups`: lookups spent once this include has been fully evaluated.

`min_lookups > 10`: mail matched in this include always returns permerror. `max_lookups > 10`: it can.

## What-if

A what-if is a transaction: begin, one write, the same read queries, rollback.

| Scenario | Write |
|---|---|
| A record costs one more lookup | `SET d.own_lookups = d.own_lookups + 1` |
| A site adds a sender | `CREATE (site)-[:INCLUDES {pos}]->(record)` |
| A record stops existing | delete its outgoing edges, `SET d.status = 'nxdomain'` |

The first scenario also has a read-only form, `queries/breaks_if_plus_one.cypher`; the two must name
the same sites, and a test and the app check that they do. After rollback the store file is
byte-identical (CLI, Python) and the in-browser graph has the same fingerprint.

## Queries

One statement per file in `queries/`, parameters as `$name`. The CLI, the browser and the agent's MCP
server run these files; nothing keeps its own copy. `web/test/parity.test.ts` asserts that Relate WASM
returns the rows the CLI returned (`tests/golden/`).

| File | Parameters | Answers |
|---|---|---|
| `lookups` | `name` | lookups, verdict, record status, opaque and dangling targets for one domain |
| `senders` | `name` | each direct include with its lookup range |
| `tree` | `name` | every include path from the domain |
| `dangling` | `name` | paths that end in a missing or SPF-less name |
| `paths` | `seed`, `name` | every path from a site to a record |
| `radius` | `name` | sites that evaluate this record, with their lookups |
| `hidden_dependents` | `name` | sites that evaluate this record without naming it |
| `breaks_if_plus_one` | `name` | sites that cross 10 if this record costs one more lookup |
| `top_vendors` | | records ranked by how many sites evaluate them |
| `top_operators` | | operators ranked by sites, across all their records |
| `worst_plus_one` | | the one-lookup changes that move the most sites past 10 |
| `over_limit`, `on_edge` | | sites past 10, sites at 9 or 10 |
| `site_lookups` | | lookups of every ranked site with an SPF record |
| `dangling_from_seeds` | | sites that reach a missing or SPF-less name |
| `deepest_chains` | `depth` | include chains of that many hops |
| `stats` | | totals |

## Wording

Zonefall measures the SPF check. It does not measure delivery: what a receiver does with permerror is
its own decision, DMARC counts it as an SPF failure, and DKIM can still carry the message.

So the app, the docs and the agent say "needs N of 10 allowed lookups on this path" and "returns
permerror". They do not say a site's mail breaks, stops or goes to spam.

## Not modelled

- The limit of 10 names per `mx` or `ptr` term and the limit of 2 void lookups.
- Macro targets: one lookup each, nothing below them.
- Paths longer than 10 includes. The deepest chain in the snapshot is 10.
- Include loops. The snapshot has none; a live check that finds one reports the loop.
- Two `redirect=` modifiers in one record (a permerror); the last one is used.

## Disclosure

A dangling include whose registrable domain is unregistered could be taken over by registering it.
The crawler checks every `nxdomain` target for that and would store such a name as
`redacted-<hash>` with `redacted = true`, keeping the real name in a git-ignored file. In this
snapshot 14 targets do not exist and none of them can be registered, so nothing is redacted.
