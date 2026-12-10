// Seeds that would cross 10 if this record cost one more lookup. Each path from a seed to the
// record evaluates it once, so the seed's cost grows by the number of such paths.
MATCH (:Domain {name: $name})<-[:INCLUDES|REDIRECTS*0..10]-(s:Domain {seed: true})
WITH s, count(*) AS visits
MATCH p = (s)-[:INCLUDES|REDIRECTS*0..10]->(t:Domain)
WITH s, visits, count(p) - 1 + sum(t.own_lookups) AS lookups
WHERE lookups <= 10 AND lookups + visits > 10
RETURN s.name AS seed, s.rank AS rank, lookups, lookups + visits AS after
ORDER BY rank
