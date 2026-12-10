"""data/crawl.jsonl -> store/zonefall.rl and data/graph.json (the browser export).

Run from the repo root: python -m build.build_store
"""

import json
import subprocess
from pathlib import Path

import relate

from crawler.spf import parse

CRAWL = Path("data/crawl.jsonl")
EXPORT = Path("data/graph.json")
STORE = Path("store/zonefall.rl")
BATCH = 2000

SCHEMA = [
    "CREATE CONSTRAINT domain_name IF NOT EXISTS FOR (d:Domain) REQUIRE d.name IS UNIQUE",
    "CREATE CONSTRAINT org_name IF NOT EXISTS FOR (o:Org) REQUIRE o.name IS UNIQUE",
    # Most queries start from the ranked sites.
    "CREATE INDEX domain_seed IF NOT EXISTS FOR (d:Domain) ON (d.seed)",
]
LOAD_ORGS = "UNWIND $rows AS name CREATE (:Org {name: name})"
LOAD_DOMAINS = """
UNWIND $rows AS row
CREATE (d:Domain {name: row.name, seed: row.seed, rank: row.rank, status: row.status, spf: row.spf,
                  own_lookups: row.own_lookups, own_pos: row.own_pos, all: row.all, redacted: row.redacted})
WITH d, row WHERE row.org IS NOT NULL
MATCH (o:Org {name: row.org})
CREATE (d)-[:OPERATED_BY]->(o)
"""
LOAD_INCLUDES = """
UNWIND $rows AS row
MATCH (a:Domain {name: row.from}), (b:Domain {name: row.to})
CREATE (a)-[:INCLUDES {pos: row.pos}]->(b)
"""
LOAD_REDIRECTS = """
UNWIND $rows AS row
MATCH (a:Domain {name: row.from}), (b:Domain {name: row.to})
CREATE (a)-[:REDIRECTS]->(b)
"""


def graph(records):
    """The contract's export shape: one row per Domain, one per INCLUDES or REDIRECTS edge."""
    domains, edges = [], []
    for r in records:
        parsed = parse(r["spf"]) if r["status"] == "spf" else {"includes": [], "redirect": None, "own_pos": [], "all": ""}
        domains.append({
            "name": r["name"], "seed": r["rank"] is not None, "rank": r["rank"], "status": r["status"],
            "spf": r.get("spf"), "own_lookups": len(parsed["own_pos"]), "own_pos": parsed["own_pos"],
            "all": parsed["all"], "redacted": r["redacted"], "org": r["org"],
        })
        edges += [{"from": r["name"], "to": to, "pos": pos, "kind": "include"} for pos, to in parsed["includes"]]
        if parsed["redirect"]:
            edges.append({"from": r["name"], "to": parsed["redirect"], "pos": None, "kind": "redirect"})
    return domains, edges


def load(conn, statement, rows):
    for i in range(0, len(rows), BATCH):
        conn.execute(statement, {"rows": rows[i:i + BATCH]})


def populate(conn, domains, edges):
    for statement in SCHEMA:
        conn.execute(statement)
    load(conn, LOAD_ORGS, sorted({d["org"] for d in domains if d["org"]}))
    load(conn, LOAD_DOMAINS, domains)
    load(conn, LOAD_INCLUDES, [e for e in edges if e["kind"] == "include"])
    load(conn, LOAD_REDIRECTS, [e for e in edges if e["kind"] == "redirect"])


def main():
    records = [json.loads(line) for line in CRAWL.read_text().splitlines()]
    domains, edges = graph(records)
    meta = json.loads(Path("data/crawl_meta.json").read_text())
    EXPORT.write_text(json.dumps({"generated": meta["crawl_started"], "domains": domains, "includes": edges}) + "\n")

    # Write into a scratch store, then clone: a clone holds only the current state, without WAL history.
    scratch = STORE.with_suffix(".tmp.rl")
    scratch.unlink(missing_ok=True)
    STORE.unlink(missing_ok=True)
    conn = relate.connect(str(scratch))
    populate(conn, domains, edges)
    conn.close()
    subprocess.run(["relate", "clone", str(scratch), str(STORE)], check=True, stdout=subprocess.DEVNULL)
    scratch.unlink()
    print(f"{len(domains)} domains, {len(edges)} edges -> {STORE} ({STORE.stat().st_size} bytes), {EXPORT}")


if __name__ == "__main__":
    main()
