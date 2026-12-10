// Seeds at 9 or 10 lookups: one or two more lookups anywhere in their tree put them past 10.
MATCH p = (s:Domain {seed: true})-[:INCLUDES|REDIRECTS*0..10]->(t:Domain)
WITH s, count(p) - 1 + sum(t.own_lookups) AS lookups
WHERE lookups IN [9, 10]
RETURN s.name AS seed, s.rank AS rank, lookups
ORDER BY rank
