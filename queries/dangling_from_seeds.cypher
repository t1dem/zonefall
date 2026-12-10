// Sites whose SPF tree reaches a name that does not exist or has no SPF record, with the path to it.
MATCH p = (s:Domain {seed: true})-[:INCLUDES|REDIRECTS*1..10]->(t:Domain)
WHERE t.status IN ['nxdomain', 'no_spf']
RETURN s.name AS seed, s.rank AS rank, [n IN nodes(p) | n.name] AS path, t.status AS status, t.redacted AS redacted
ORDER BY rank, path
