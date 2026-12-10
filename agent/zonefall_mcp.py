"""Zonefall MCP server (stdio): the named queries, and the what-if as a real transaction.

Relate's own `relate serve --mcp stdio` has read_cypher and get_schema only, so it cannot run a
write-then-rollback. This server opens the store per call, runs the files in queries/, and for a
what-if writes the change, reads the damage, rolls back and checks the store is byte-identical.

Run: .venv/bin/python agent/zonefall_mcp.py [path/to/store.rl]   (default: store/zonefall.rl)
"""

import hashlib
import json
import sys
from itertools import takewhile
from pathlib import Path

import relate

ROOT = Path(__file__).resolve().parent.parent
STORE = sys.argv[1] if len(sys.argv) > 1 else str(ROOT / "store/zonefall.rl")
QUERIES = {p.stem: p.read_text() for p in sorted((ROOT / "queries").glob("*.cypher"))}


def about(text):
    """The leading // comment of a query file, as one line."""
    return " ".join(l[2:].strip() for l in takewhile(lambda l: l.startswith("//"), text.splitlines()))


BUMP = "MATCH (d:Domain {name: $record}) SET d.own_lookups = d.own_lookups + 1"
# pos -1 sorts before every term; for "last" it goes after the highest include or own term.
ADD = """
MATCH (s:Domain {name: $site}), (v:Domain {name: $record})
OPTIONAL MATCH (s)-[i:INCLUDES]->()
WITH s, v, coalesce(max(i.pos), -1) AS last
CREATE (s)-[:INCLUDES {pos: CASE WHEN $first THEN -1
  ELSE reduce(m = last, q IN s.own_pos | CASE WHEN q > m THEN q ELSE m END) + 1 END}]->(v)
"""

TOOLS = [
    {
        "name": "query",
        "description": "Run one named Zonefall query on the SPF include graph of the top 5000 sites. "
        + " ".join(f"{k}: {about(v)}" for k, v in QUERIES.items())
        + " Pass the parameters the query names: `name` (a DNS name), `seed` (a site), `depth` (hops).",
        "inputSchema": {
            "type": "object",
            "properties": {"query": {"enum": list(QUERIES)}, "name": {"type": "string"},
                           "seed": {"type": "string"}, "depth": {"type": "integer"}},
            "required": ["query"],
        },
    },
    {
        "name": "whatif",
        "description": "Apply a change inside a transaction, read the damage, roll back. "
        "change=plus_one: `record` costs one more lookup; returns the seeds that go from at most 10 "
        "to more than 10 lookups and their sender paths over 10. change=add_include: `site` adds "
        "include:`record` as the first or last term (`position`); returns the site's lookups before and "
        "after, every sender path (direct include) with min_lookups and max_lookups after the change, and "
        "`already_evaluated_through` when the site already reaches the record inside another include.",
        "inputSchema": {
            "type": "object",
            "properties": {
                "change": {"enum": ["plus_one", "add_include"]},
                "record": {"type": "string"},
                "site": {"type": "string"},
                "position": {"enum": ["first", "last"]},
            },
            "required": ["change", "record"],
        },
    },
]


def rows(conn, query, **params):
    return [dict(r) for r in conn.execute(QUERIES[query], params)]


def query(query, **params):
    conn = relate.connect(STORE, read_only=True)
    try:
        return rows(conn, query, **{k: v for k, v in params.items() if f"${k}" in QUERIES[query]})
    finally:
        conn.close()


def over_10_paths(conn, seed):
    return [r for r in rows(conn, "senders", name=seed) if r["max_lookups"] > 10]


def whatif(change, record, site=None, position="last"):
    if change not in ("plus_one", "add_include") or position not in ("first", "last"):
        raise ValueError("change is plus_one or add_include; position is first or last")
    digest = lambda: hashlib.sha256(Path(STORE).read_bytes()).hexdigest()
    start = digest()
    conn = relate.connect(STORE)
    try:
        if change == "plus_one":
            before = {r["seed"]: r["lookups"] for r in rows(conn, "over_limit")}
            conn.autocommit = False
            if conn.execute(BUMP, {"record": record}).stats["properties_set"] != 1:
                raise ValueError(f"{record} is not in the snapshot")
            crossed = [r for r in rows(conn, "over_limit") if r["seed"] not in before]
            out = {"record": record, "count": len(crossed), "seeds_crossing": [
                {"seed": r["seed"], "rank": r["rank"], "lookups_after": r["lookups"],
                 "sender_paths_over_10": over_10_paths(conn, r["seed"])} for r in crossed]}
        else:
            before = rows(conn, "lookups", name=site)
            through = sorted({r["path"][1] for r in rows(conn, "paths", seed=site, name=record)})
            conn.autocommit = False
            params = {"site": site, "record": record, "first": position == "first"}
            if conn.execute(ADD, params).stats["relationships_created"] != 1:
                raise ValueError(f"{site} or {record} is not in the snapshot")
            out = {"site": site, "record": record, "position": position,
                   "lookups_before": before[0]["lookups"], "after": rows(conn, "lookups", name=site)[0],
                   "senders_after": rows(conn, "senders", name=site)}
            if through:  # a second include authorises nothing new and still costs its lookups
                out["already_evaluated_through"] = through
        conn.rollback()
    finally:
        conn.close()
    out["store_unchanged"] = digest() == start
    return out


def call(name, args):
    try:
        result, error = {"query": query, "whatif": whatif}[name](**args), False
    except Exception as e:  # report to the agent instead of dropping the connection
        result, error = f"{type(e).__name__}: {e}", True
    return {"content": [{"type": "text", "text": json.dumps(result)}], "isError": error}


def answer(msg):
    """The JSON-RPC reply to one message, or None for a notification."""
    if not isinstance(msg, dict):
        return {"jsonrpc": "2.0", "id": None, "error": {"code": -32600, "message": "expected one request object"}}
    method, id_, params = msg.get("method"), msg.get("id"), msg.get("params") or {}
    if id_ is None:
        return None
    if method == "initialize":
        result = {"protocolVersion": params.get("protocolVersion", "2025-06-18"), "capabilities": {"tools": {}},
                  "serverInfo": {"name": "zonefall", "version": "1"}}
    elif method == "tools/list":
        result = {"tools": TOOLS}
    elif method == "tools/call":
        result = call(params.get("name"), params.get("arguments") or {})
    elif method == "ping":
        result = {}
    else:
        return {"jsonrpc": "2.0", "id": id_, "error": {"code": -32601, "message": f"no method {method}"}}
    return {"jsonrpc": "2.0", "id": id_, "result": result}


def main():
    for line in sys.stdin:
        if not line.strip():
            continue
        try:
            reply = answer(json.loads(line))
        except json.JSONDecodeError:
            reply = {"jsonrpc": "2.0", "id": None, "error": {"code": -32700, "message": "not JSON"}}
        if reply:
            print(json.dumps(reply), flush=True)


if __name__ == "__main__":
    main()
