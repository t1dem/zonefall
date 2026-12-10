// Every include path from the domain, one row per path, for drawing the tree.
MATCH p = (:Domain {name: $name})-[:INCLUDES|REDIRECTS*1..10]->(t:Domain)
WITH p, t, last(relationships(p)) AS r
RETURN [n IN nodes(p) | n.name] AS path, type(r) AS kind, r.pos AS pos,
       t.status AS status, t.own_lookups AS own_lookups, t.redacted AS redacted
ORDER BY path, pos
