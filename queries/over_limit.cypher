// Seeds already over 10 lookups: their SPF evaluates to PermError.
MATCH p = (s:Domain {seed: true})-[:INCLUDES|REDIRECTS*0..10]->(t:Domain)
WITH s, count(p) - 1 + sum(t.own_lookups) AS lookups
WHERE lookups > 10
RETURN s.name AS seed, s.rank AS rank, lookups
ORDER BY rank
