// Every path from a site to a record: the chains through which a change in the record reaches the site.
MATCH p = (:Domain {name: $seed})-[:INCLUDES|REDIRECTS*1..10]->(:Domain {name: $name})
RETURN [n IN nodes(p) | n.name] AS path
ORDER BY path
