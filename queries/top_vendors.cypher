// Records ranked by how many seeds reach them (their reverse radius).
MATCH (s:Domain {seed: true})-[:INCLUDES|REDIRECTS*1..10]->(v:Domain)
WITH v, count(DISTINCT s) AS seeds
RETURN v.name AS name, seeds, v.status AS status, v.own_lookups AS own_lookups
ORDER BY seeds DESC, name
LIMIT 100
