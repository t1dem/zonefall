"""What-if as a real transaction: a record costs one more lookup, read the damage, roll back.

Run from the repo root: python -m build.whatif sendgrid.net
"""

import hashlib
import sys
from pathlib import Path

import relate

from build.cli import STORE, rows, statement

BUMP = "MATCH (d:Domain {name: $name}) SET d.own_lookups = d.own_lookups + 1"


def digest():
    return hashlib.sha256(Path(STORE).read_bytes()).hexdigest()


def whatif(name):
    """Seeds that cross 10 lookups when `name` costs one more, as {seed: lookups after}."""
    conn = relate.connect(STORE)
    try:
        over = lambda: {r["seed"]: r["lookups"] for r in conn.execute(statement("over_limit"))}
        before = over()
        conn.autocommit = False
        if conn.execute(BUMP, {"name": name}).stats["properties_set"] != 1:
            raise SystemExit(f"no record named {name}")
        after = over()
        conn.rollback()
    finally:
        conn.close()
    return {seed: after[seed] for seed in after.keys() - before.keys()}


def main():
    name = sys.argv[1]
    start = digest()
    broken = whatif(name)
    predicted = {r["seed"]: r["after"] for r in rows("breaks_if_plus_one", name=name)}
    for seed, lookups in sorted(broken.items()):
        print(f"{seed}: {lookups} lookups")
    unchanged = digest() == start
    print(f"{len(broken)} seeds cross 10 lookups if {name} costs one more")
    print(f"same as breaks_if_plus_one.cypher: {broken == predicted}")
    print(f"store unchanged: {unchanged} (sha256 {start[:16]})")
    if broken != predicted or not unchanged:
        sys.exit(1)


if __name__ == "__main__":
    main()
