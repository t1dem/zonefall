// Totals for the findings page.
MATCH p = (s:Domain {seed: true})-[:INCLUDES|REDIRECTS*0..10]->(t:Domain)
WITH s, count(p) - 1 + sum(t.own_lookups) AS lookups, max(length(p)) AS depth
WITH count(s) AS seeds,
     sum(CASE WHEN s.status = 'spf' THEN 1 ELSE 0 END) AS seeds_with_spf,
     sum(CASE WHEN lookups > 10 THEN 1 ELSE 0 END) AS over_limit,
     sum(CASE WHEN lookups IN [9, 10] THEN 1 ELSE 0 END) AS on_edge,
     max(depth) AS deepest_chain
RETURN seeds, seeds_with_spf, over_limit, on_edge, deepest_chain,
       COUNT { (:Domain) } AS domains,
       COUNT { (:Org) } AS orgs,
       COUNT { (d:Domain {status: 'nxdomain'}) WHERE EXISTS { (:Domain)-[:INCLUDES|REDIRECTS]->(d) } } AS dangling_targets,
       COUNT { (d:Domain {redacted: true}) } AS takeover_candidates
