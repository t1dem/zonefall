// Paths from the domain that end in a name that does not exist or has no SPF record (both PermErrors).
MATCH p = (:Domain {name: $name})-[:INCLUDES|REDIRECTS*1..10]->(t:Domain)
WHERE t.status IN ['nxdomain', 'no_spf']
RETURN [n IN nodes(p) | n.name] AS path, t.status AS status, t.redacted AS redacted
ORDER BY path
