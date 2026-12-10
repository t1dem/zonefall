// Records ranked by how many seeds evaluate them (their reverse radius). Like radius.cypher, a
// record that is itself a ranked site counts for its own check.
MATCH (s:Domain {seed: true})-[:INCLUDES|REDIRECTS*0..10]->(v:Domain)
WITH v, count(DISTINCT s) AS seeds
RETURN v.name AS name, seeds, v.status AS status, v.own_lookups AS own_lookups
ORDER BY seeds DESC, name
LIMIT 100
