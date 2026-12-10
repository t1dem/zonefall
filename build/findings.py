"""Write data/findings.json from the store, through the CLI.

Run from the repo root: python -m build.findings
"""

import json
from pathlib import Path

from build.cli import rows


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
        "dangling_from_seeds": rows("dangling_from_seeds"),
        "top_vendors": rows("top_vendors")[:20],
        "worst_plus_one": rows("worst_plus_one"),
        "deepest_chains": rows("deepest_chains", depth=stats["deepest_chain"]),
    }
    Path("data/findings.json").write_text(json.dumps(findings, indent=1) + "\n")


if __name__ == "__main__":
    main()
