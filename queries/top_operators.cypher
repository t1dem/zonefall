// Operators (registrable domains) ranked by how many sites evaluate at least one of their records.
// One operator can sit behind many records: a per-record ranking hides it.
MATCH (s:Domain {seed: true})-[:INCLUDES|REDIRECTS*1..10]->(d:Domain)-[:OPERATED_BY]->(o:Org)
WHERE NOT EXISTS { (s)-[:OPERATED_BY]->(o) }
RETURN o.name AS operator, count(DISTINCT s) AS sites, count(DISTINCT d) AS records
ORDER BY sites DESC, operator
LIMIT 50
