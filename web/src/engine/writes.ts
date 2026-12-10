// The app's own statements: schema, loading rows, and the what-if mutations.
// Every figure a panel shows comes from the named queries in ../queries.

export const SCHEMA = [
  'CREATE CONSTRAINT domain_name IF NOT EXISTS FOR (d:Domain) REQUIRE d.name IS UNIQUE',
  'CREATE CONSTRAINT org_name IF NOT EXISTS FOR (o:Org) REQUIRE o.name IS UNIQUE',
  'CREATE INDEX domain_seed IF NOT EXISTS FOR (d:Domain) ON (d.seed)',
];

// The snapshot goes into an empty store as orgs, then domains with their org, then edges.
// Matching by name through the unique constraints is faster in Relate 1.6 than one statement
// that carries every created node in a list, and much faster than FOREACH per org.
export const LOAD_SNAPSHOT = [
  'UNWIND $orgs AS name CREATE (:Org {name: name})',
  `UNWIND $domains AS row
CREATE (d:Domain {name: row.name, seed: row.seed, rank: row.rank, status: row.status, spf: row.spf,
                  own_lookups: row.own_lookups, own_pos: row.own_pos, all: row.all, redacted: row.redacted})
WITH d, row WHERE row.org IS NOT NULL
MATCH (o:Org {name: row.org})
CREATE (d)-[:OPERATED_BY]->(o)`,
  `UNWIND $edges AS e
MATCH (a:Domain {name: e.from}), (b:Domain {name: e.to})
FOREACH (_ IN CASE WHEN e.kind = 'include' THEN [1] ELSE [] END | CREATE (a)-[:INCLUDES {pos: e.pos}]->(b))
FOREACH (_ IN CASE WHEN e.kind = 'redirect' THEN [1] ELSE [] END | CREATE (a)-[:REDIRECTS]->(b))`,
];

// A live check writes the names it resolved. MERGE, because they can already be in the graph.
export const WRITE_LIVE = [
  `UNWIND $domains AS row
MERGE (d:Domain {name: row.name})
ON CREATE SET d.seed = false
SET d.status = row.status, d.spf = row.spf, d.own_lookups = row.own_lookups, d.own_pos = row.own_pos, d.all = row.all, d.redacted = false
FOREACH (org IN CASE WHEN row.org IS NULL THEN [] ELSE [row.org] END |
  MERGE (o:Org {name: org}) MERGE (d)-[:OPERATED_BY]->(o))`,
  `UNWIND $edges AS e
MATCH (a:Domain {name: e.from}), (b:Domain {name: e.to})
FOREACH (_ IN CASE WHEN e.kind = 'include' THEN [1] ELSE [] END | MERGE (a)-[:INCLUDES {pos: e.pos}]->(b))
FOREACH (_ IN CASE WHEN e.kind = 'redirect' THEN [1] ELSE [] END | MERGE (a)-[:REDIRECTS]->(b))`,
];

// Asking DNS again for a snapshot record replaces its edges; rank and seed stay.
export const UNLINK = 'MATCH (:Domain {name: $name})-[r:INCLUDES|REDIRECTS]->() DELETE r';

export const KNOWN = 'MATCH (d:Domain) WHERE d.name IN $names RETURN d.name AS name';

export const NAMES = 'MATCH (d:Domain) RETURN d.name AS name ORDER BY name';

export const RECORD = 'MATCH (d:Domain {name: $name}) RETURN d.status AS status, d.spf AS spf, d.rank AS rank';

export const INCLUDED = 'MATCH (:Domain {name: $me})-[i:INCLUDES]->(:Domain {name: $vendor}) RETURN count(i) AS n';

export const VERSION = "CALL dbms.components() YIELD name, versions WHERE name = 'Relate' RETURN versions[0] AS version";

// Every node, relationship and property the queries read, in a stable order: records, then edges.
// The worker hashes the rows to prove a rolled-back what-if left the graph as it was. Two plain scans
// cost half of one OPTIONAL MATCH over the same graph.
export const FINGERPRINT = [
  `MATCH (d:Domain)
RETURN d.name AS name, d.seed AS seed, d.status AS status, d.spf AS spf, d.own_lookups AS own, d.own_pos AS own_pos
ORDER BY name`,
  `MATCH (d:Domain)-[r:INCLUDES|REDIRECTS]->(t:Domain)
RETURN d.name AS name, type(r) AS rel, r.pos AS pos, t.name AS target
ORDER BY name, rel, pos, target`,
];

// Each takes its values as parameters. add_vendor puts the include first (pos -1 sorts
// before every term) or right after the last term that costs a lookup, as the agent's MCP tool does.
export const MUTATIONS = {
  plus_one: 'MATCH (d:Domain {name: $vendor}) SET d.own_lookups = d.own_lookups + 1',
  add_vendor: `MATCH (me:Domain {name: $me}), (v:Domain {name: $vendor})
WITH me, v, reduce(m = -1, p IN coalesce(me.own_pos, []) + [(me)-[i:INCLUDES]->() | i.pos] | CASE WHEN p > m THEN p ELSE m END) AS last
CREATE (me)-[:INCLUDES {pos: CASE WHEN $first THEN -1 ELSE last + 1 END}]->(v)`,
  nxdomain: `MATCH (d:Domain {name: $vendor})
OPTIONAL MATCH (d)-[r:INCLUDES|REDIRECTS]->()
DELETE r
SET d.status = 'nxdomain', d.spf = null, d.own_lookups = 0, d.own_pos = []`,
} as const;

export type Scenario = keyof typeof MUTATIONS;
