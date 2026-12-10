// Per sender path: evaluation runs left to right and stops at the first match, so mail matched
// inside a direct include is checked with at least min_lookups (everything before it, plus the
// include) and at most max_lookups (once the include is fully evaluated).
MATCH (root:Domain {name: $name})-[i:INCLUDES]->(c:Domain)
MATCH p = (c)-[:INCLUDES|REDIRECTS*0..9]->(t:Domain)
WITH root, i.pos AS pos, c, count(p) + sum(t.own_lookups) AS cost
ORDER BY pos
WITH root, collect({pos: pos, sender: c.name, status: c.status, cost: cost}) AS senders
UNWIND range(0, size(senders) - 1) AS k
WITH senders[k] AS s,
     size([q IN root.own_pos WHERE q < senders[k].pos]) + reduce(n = 0, e IN senders[0..k] | n + e.cost) AS before
RETURN s.pos AS pos, s.sender AS sender, s.status AS status, before + 1 AS min_lookups, before + s.cost AS max_lookups
ORDER BY pos
