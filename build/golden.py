"""Write tests/golden/<query>.json: what each named query returns from the CLI for fixed parameters.

The web app asserts that Relate WASM returns the same rows from data/graph.json.
Run from the repo root: python -m build.golden
"""

import json
from pathlib import Path

from build.cli import rows

PARAMS = {
    "lookups": {"name": "github.com"},
    "tree": {"name": "github.com"},
    "dangling": {"name": "withgoogle.com"},
    "radius": {"name": "sendgrid.net"},
    "breaks_if_plus_one": {"name": "sendgrid.net"},
    "senders": {"name": "meesho.com"},
    "top_vendors": {},
    "over_limit": {},
    "on_edge": {},
    "stats": {},
    "site_lookups": {},
    "top_operators": {},
    "hidden_dependents": {"name": "amazonses.com"},
    "dangling_from_seeds": {},
    "worst_plus_one": {},
    "deepest_chains": {"depth": 10},
    "paths": {"seed": "github.com", "name": "ab.sendgrid.net"},
}


def main():
    out = Path("tests/golden")
    out.mkdir(parents=True, exist_ok=True)
    for query, params in PARAMS.items():
        golden = {"query": query, "params": params, "rows": rows(query, **params)}
        (out / f"{query}.json").write_text(json.dumps(golden, indent=1) + "\n")


if __name__ == "__main__":
    main()
