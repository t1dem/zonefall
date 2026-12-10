// Include chains of exactly $depth hops from a site (stats.cypher gives the deepest depth).
MATCH p = (s:Domain {seed: true})-[:INCLUDES|REDIRECTS*1..10]->(:Domain)
WHERE length(p) = $depth
RETURN s.name AS seed, s.rank AS rank, [n IN nodes(p) | n.name] AS path
ORDER BY rank, path
