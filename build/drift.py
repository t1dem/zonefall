"""What moved between crawls of the same sites: data/drift/<time>/crawl.jsonl -> data/DRIFT.md.

Each crawl is loaded into its own in-memory Relate graph and asked the same named query. The premise
of Zonefall is that a site's lookup count changes when a record it does not control changes; this
measures how often that happened between two reads of DNS.

Run from the repo root: python -m build.drift
"""

import json
from pathlib import Path

import relate

from build.build_store import graph, populate
from build.cli import statement

DRIFT = Path("data/drift")


def read(crawl):
    """({name: record}, {site: lookups}, {name: [names it includes]}) for one crawl."""
    records = [json.loads(line) for line in (crawl / "crawl.jsonl").read_text().splitlines()]
    domains, edges = graph(records)
    conn = relate.connect(":memory:")
    populate(conn, domains, edges)
    lookups = {r["seed"]: r["lookups"] for r in conn.execute(statement("site_lookups"))}
    conn.close()
    children = {}
    for e in edges:
        children.setdefault(e["from"], []).append(e["to"])
    return {r["name"]: r for r in records}, lookups, children


def reach(name, children, seen=None):
    seen = set() if seen is None else seen
    for child in children.get(name, []):
        if child not in seen:
            seen.add(child)
            reach(child, children, seen)
    return seen


def compare(a, b):
    (rec_a, look_a, _), (rec_b, look_b, children) = a, b
    text = lambda rec, name: (rec.get(name) or {}).get("spf")
    changed = {n for n in rec_a.keys() & rec_b.keys() if text(rec_a, n) != text(rec_b, n)}
    moved = sorted(s for s in look_a.keys() & look_b.keys() if look_a[s] != look_b[s])
    # A site moved by someone else: its own record is the same text, a record below it is not.
    by_others = [(s, sorted(reach(s, children) & changed)) for s in moved if s not in changed]
    return {
        "records_changed": len(changed),
        "vendor_records_changed": sum(rec_b[n]["rank"] is None for n in changed),
        "sites_moved": len(moved),
        "moved_by_others": [(s, look_a[s], look_b[s], via) for s, via in by_others if via],
        "crossed_up": [s for s in moved if look_a[s] <= 10 < look_b[s]],
        "crossed_down": [s for s in moved if look_b[s] <= 10 < look_a[s]],
    }


def main():
    crawls = sorted(p for p in DRIFT.iterdir() if (p / "crawl.jsonl").exists())
    first = read(crawls[0])
    out = ["# Drift", "",
           "Crawls of the same Tranco list, each compared with the first "
           f"(`{crawls[0].name}`). Written by `python -m build.drift`.", ""]
    for crawl in crawls[1:]:
        d = compare(first, read(crawl))
        others = d["moved_by_others"]
        out += [f"## {crawls[0].name} to {crawl.name}", "",
                f"- {d['records_changed']} records changed their SPF text, {d['vendor_records_changed']} of them vendor records.",
                f"- {d['sites_moved']} sites need a different number of lookups; {len(others)} of them did not touch "
                "their own record.",
                f"- Crossed 10 upwards: {', '.join(d['crossed_up']) or 'none'}. Downwards: {', '.join(d['crossed_down']) or 'none'}.",
                ""]
        if others:
            out += ["| Site | Lookups | Record that changed below it |", "|---|---|---|"]
            out += [f"| {s} | {x} to {y} | {', '.join(f'`{v}`' for v in via[:3])} |" for s, x, y, via in others[:15]]
            out.append("")
    Path("data/DRIFT.md").write_text("\n".join(out))
    print("\n".join(out))


if __name__ == "__main__":
    main()
