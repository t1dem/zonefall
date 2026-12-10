// breaks_if_plus_one.cypher for every record at once: the single one-lookup changes that
// push the most sites past 10.
MATCH p = (s:Domain {seed: true})-[:INCLUDES|REDIRECTS*0..10]->(t:Domain)
WITH s, count(p) - 1 + sum(t.own_lookups) AS lookups
WHERE lookups <= 10
MATCH (s)-[:INCLUDES|REDIRECTS*0..10]->(v:Domain)
WITH v, s, lookups, count(*) AS visits
WHERE lookups + visits > 10
RETURN v.name AS name, count(s) AS seeds_past_10
ORDER BY seeds_past_10 DESC, name
LIMIT 10
