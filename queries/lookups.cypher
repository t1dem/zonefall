// Lookup count and verdict for one domain: one lookup per include or redirect edge on every path,
// plus the own_lookups of every record on every path (a record reached twice is evaluated twice).
MATCH p = (root:Domain {name: $name})-[:INCLUDES|REDIRECTS*0..10]->(t:Domain)
WITH root, count(p) - 1 + sum(t.own_lookups) AS lookups
RETURN root.name AS name, lookups,
       CASE WHEN lookups > 10 THEN 'PERMERROR' WHEN lookups >= 9 THEN 'EDGE' ELSE 'OK' END AS verdict
