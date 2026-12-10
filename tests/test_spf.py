import relate

from build.build_store import graph, populate
from build.cli import statement
from crawler.spf import parse, spf_records


def test_parse_tricky_record():
    record = "v=spf1  +a:mail.x.test/24 MX//64 ?exists:%{i}._spf.x.test ptr Include:Vendor.Test. ip6:::1 exp=why.x.test ~ALL redirect=y.test"
    assert parse(record) == {
        "includes": [(4, "vendor.test")],
        "redirect": None,  # ignored, the record has an all mechanism
        "own_pos": [0, 1, 2, 3],
        "all": "~",
    }
    assert parse("v=spf1 include:%{d}.x.test redirect=y.test") == {
        "includes": [(0, "%{d}.x.test")], "redirect": "y.test", "own_pos": [], "all": "",
    }


def test_spf_records_needs_the_exact_version_tag():
    assert spf_records(["v=spf1 -all", "v=spf10 -all", "spf2.0/pra", "V=SPF1", "google-site-verification=x"]) == ["v=spf1 -all", "V=SPF1"]


def record(name, spf, rank=None):
    return {"name": name, "rank": rank, "status": "spf", "spf": spf, "org": None, "redacted": False}


# root: 2 includes + mx; a: include + a; b: include; c: exists, reached through a and through b,
# so it is evaluated twice. Edges on every path: 4. Own lookups: 1 + 1 + 0 + 2 x 1. Total 8.
# redirector adds its redirect edge: 9. macro: one include of an opaque macro target: 1.
FIXTURE = [
    record("root.test", "v=spf1 include:a.test include:b.test mx -all", rank=1),
    record("a.test", "v=spf1 include:c.test a -all"),
    record("b.test", "v=spf1 include:c.test ~all"),
    record("c.test", "v=spf1 exists:%{i}.c.test ip4:192.0.2.1 -all"),
    record("redirector.test", "v=spf1 redirect=root.test", rank=2),
    record("macro.test", "v=spf1 include:%{d}.m.test -all", rank=3),
    {"name": "%{d}.m.test", "rank": None, "status": "macro", "org": None, "redacted": False},
]


def fixture_store():
    conn = relate.connect(":memory:")
    populate(conn, *graph(FIXTURE))
    return conn


def test_lookup_count_walks_every_path():
    conn = fixture_store()
    verdicts = {
        name: tuple(conn.execute(statement("lookups"), {"name": name}).single()[k] for k in ("lookups", "verdict"))
        for name in ["root.test", "redirector.test", "macro.test"]
    }
    assert verdicts == {"root.test": (8, "OK"), "redirector.test": (9, "EDGE"), "macro.test": (1, "OK")}


def test_senders_count_what_comes_before_each_include():
    # a.test costs 4 (its include, its include of c, a, exists); b.test costs 3; mx comes after both.
    rows = fixture_store().execute(statement("senders"), {"name": "root.test"})
    assert [(r["sender"], r["min_lookups"], r["max_lookups"]) for r in rows] == [("a.test", 1, 4), ("b.test", 5, 7)]
