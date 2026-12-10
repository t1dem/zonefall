// Lookup count and verdict for one domain, read to the end: one lookup per include or redirect edge
// on every path, plus the own_lookups of every record on every path (a record reached twice is
// evaluated twice). `opaque` counts macro targets, whose own cost cannot be read offline; `dangling`
// counts include targets that do not exist or have no SPF record, which return permerror when reached.
MATCH p = (root:Domain {name: $name})-[:INCLUDES|REDIRECTS*0..10]->(t:Domain)
WITH root, count(p) - 1 + sum(t.own_lookups) AS lookups,
     sum(CASE WHEN t.status = 'macro' THEN 1 ELSE 0 END) AS opaque,
     sum(CASE WHEN t <> root AND t.status IN ['nxdomain', 'no_spf'] THEN 1 ELSE 0 END) AS dangling
RETURN root.name AS name, root.status AS status, lookups, opaque, dangling,
       CASE WHEN root.status <> 'spf' THEN toUpper(root.status)
            WHEN lookups > 10 OR dangling > 0 THEN 'PERMERROR'
            WHEN lookups >= 9 THEN 'EDGE' ELSE 'OK' END AS verdict
