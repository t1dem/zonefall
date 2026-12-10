"""Write data/findings.json from the store, through the CLI.

Run from the repo root: python -m build.findings
"""

import json
from pathlib import Path

from build.cli import rows, run

DANGLING_FROM_SEEDS = """
MATCH p = (s:Domain {seed: true})-[:INCLUDES|REDIRECTS*1..10]->(t:Domain)
WHERE t.status IN ['nxdomain', 'no_spf']
RETURN s.name AS seed, s.rank AS rank, [n IN nodes(p) | n.name] AS path, t.status AS status, t.redacted AS redacted
ORDER BY rank, path
"""
# breaks_if_plus_one.cypher for every record at once: which single +1 breaks the most seeds.
WORST_PLUS_ONE = """
MATCH p = (s:Domain {seed: true})-[:INCLUDES|REDIRECTS*0..10]->(t:Domain)
WITH s, count(p) - 1 + sum(t.own_lookups) AS lookups
WHERE lookups <= 10
MATCH (s)-[:INCLUDES|REDIRECTS*0..10]->(v:Domain)
WITH v, s, lookups, count(*) AS visits
WHERE lookups + visits > 10
RETURN v.name AS name, count(s) AS seeds_past_10
ORDER BY seeds_past_10 DESC, name
LIMIT 10
"""
DEEPEST = """
MATCH p = (s:Domain {seed: true})-[:INCLUDES|REDIRECTS*1..10]->(:Domain)
WHERE length(p) = $depth
RETURN s.name AS seed, s.rank AS rank, [n IN nodes(p) | n.name] AS path
ORDER BY rank, path
"""


def sender_paths(seed):
    """Direct includes of an over-limit seed whose mail needs more than 10 lookups: always, or only sometimes."""
    senders = rows("senders", name=seed["seed"])
    return {
        **seed,
        "always": [s["sender"] for s in senders if s["min_lookups"] > 10],
        "sometimes": [s["sender"] for s in senders if s["min_lookups"] <= 10 < s["max_lookups"]],
    }


def main():
    stats = rows("stats")[0]
    over_limit = rows("over_limit")
    findings = {
        "crawl": json.loads(Path("data/crawl_meta.json").read_text()),
        "stats": stats,
        "over_limit": [sender_paths(seed) for seed in over_limit],
        "dangling_from_seeds": run(DANGLING_FROM_SEEDS),
        "top_vendors": rows("top_vendors")[:20],
        "worst_plus_one": run(WORST_PLUS_ONE),
        "deepest_chains": run(DEEPEST, depth=stats["deepest_chain"]),
    }
    Path("data/findings.json").write_text(json.dumps(findings, indent=1) + "\n")


if __name__ == "__main__":
    main()
