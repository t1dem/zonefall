// Seeds that reach this record, with their current lookup count.
MATCH (:Domain {name: $name})<-[:INCLUDES|REDIRECTS*0..10]-(s:Domain {seed: true})
WITH DISTINCT s
MATCH p = (s)-[:INCLUDES|REDIRECTS*0..10]->(t:Domain)
WITH s, count(p) - 1 + sum(t.own_lookups) AS lookups
RETURN s.name AS seed, s.rank AS rank, lookups
ORDER BY lookups DESC, rank
