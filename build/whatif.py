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
    """Seeds that cross 10 lookups when `name` costs one more, as {seed: lookups after},
    and their sender paths that now need more than 10, as [(seed, sender, min, max)]."""
    conn = relate.connect(STORE)
    try:
        over = lambda: {r["seed"]: r["lookups"] for r in conn.execute(statement("over_limit"))}
        before = over()
        conn.autocommit = False
        if conn.execute(BUMP, {"name": name}).stats["properties_set"] != 1:
            raise SystemExit(f"no record named {name}")
        after = over()
        crossed = {seed: after[seed] for seed in after.keys() - before.keys()}
        paths = [
            (seed, r["sender"], r["min_lookups"], r["max_lookups"])
            for seed in sorted(crossed)
            for r in conn.execute(statement("senders"), {"name": seed})
            if r["max_lookups"] > 10
        ]
        conn.rollback()
    finally:
        conn.close()
    return crossed, paths


def main():
    if len(sys.argv) != 2:
        sys.exit("usage: make whatif VENDOR=sendgrid.net")
    name = sys.argv[1]
    start = digest()
    crossed, paths = whatif(name)
    predicted = {r["seed"]: r["after"] for r in rows("breaks_if_plus_one", name=name)}
    # A site listed here need not send through `name`: the extra lookup pushes every sender after it.
    print(f"If {name} cost one more lookup, these sender paths would need more than 10:")
    for seed, sender, low, high in paths:
        need = high if low == high else f"{low} to {high}"
        print(f"{seed}: mail sent through {sender} needs {need} of 10 allowed lookups on this path")
    # senders.cypher covers includes; the 11th lookup can also be an a, mx or ptr term after the last one.
    for seed in sorted(crossed.keys() - {path[0] for path in paths}):
        print(f"{seed}: mail matched after its last include needs {crossed[seed]} of 10 allowed lookups")
    unchanged = digest() == start
    sites = "1 more site needs" if len(crossed) == 1 else f"{len(crossed)} more sites need"
    print(f"{sites} more than 10 lookups, read to the end, if {name} costs one more")
    print(f"same seeds as breaks_if_plus_one.cypher: {crossed == predicted}")
    print(f"store unchanged: {unchanged} (sha256 {start[:16]})")
    if crossed != predicted or not unchanged:
        sys.exit(1)


if __name__ == "__main__":
    main()
