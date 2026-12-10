// Lookup count of every ranked site that publishes an SPF record.
MATCH p = (s:Domain {seed: true, status: 'spf'})-[:INCLUDES|REDIRECTS*0..10]->(t:Domain)
RETURN s.name AS seed, count(p) - 1 + sum(t.own_lookups) AS lookups
ORDER BY seed
