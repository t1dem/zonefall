// Sites that evaluate this record without naming it: it arrives inside another record they include.
MATCH (s:Domain {seed: true})-[:INCLUDES|REDIRECTS]->(via:Domain)-[:INCLUDES|REDIRECTS*1..9]->(v:Domain {name: $name})
WHERE NOT EXISTS { (s)-[:INCLUDES|REDIRECTS]->(v) }
RETURN s.name AS seed, s.rank AS rank, collect(DISTINCT via.name) AS via
ORDER BY rank
