import relate

from build.build_store import graph, populate
from build.cli import statement
from crawler.spf import parse, spf_records


def test_parse_tricky_record():
    record = "v=spf1  +a:mail.x.test/24 MX//64 ?exists:%{i}._spf.x.test ptr Include:Vendor.Test. ip6:::1 exp=why.x.test ~ALL redirect=y.test"
    assert parse(record) == {
        "includes": [(4, "vendor.test")],
        "redirect": None,  # ignored, the record has an all mechanism
        "own_lookups": 4,
        "all": "~",
    }
    assert parse("v=spf1 include:%{d}.x.test redirect=y.test") == {
        "includes": [(0, "%{d}.x.test")], "redirect": "y.test", "own_lookups": 0, "all": "",
    }


def test_spf_records_needs_the_exact_version_tag():
    assert spf_records(["v=spf1 -all", "v=spf10 -all", "spf2.0/pra", "V=SPF1", "google-site-verification=x"]) == ["v=spf1 -all", "V=SPF1"]


def record(name, spf, rank=None):
    return {"name": name, "rank": rank, "status": "spf", "spf": spf, "org": None, "redacted": False}


def test_lookup_count_walks_every_path():
    # root: 2 includes + mx; a: include + a; b: include; c: exists, reached through a and through b,
    # so it is evaluated twice. Edges on every path: 4. Own lookups: 1 + 1 + 0 + 2 x 1. Total 8.
    # redirector adds its redirect edge: 9. macro: one include of an opaque macro target: 1.
    records = [
        record("root.test", "v=spf1 include:a.test include:b.test mx -all", rank=1),
        record("a.test", "v=spf1 include:c.test a -all"),
        record("b.test", "v=spf1 include:c.test ~all"),
        record("c.test", "v=spf1 exists:%{i}.c.test ip4:192.0.2.1 -all"),
        record("redirector.test", "v=spf1 redirect=root.test", rank=2),
        record("macro.test", "v=spf1 include:%{d}.m.test -all", rank=3),
        {"name": "%{d}.m.test", "rank": None, "status": "macro", "org": None, "redacted": False},
    ]
    conn = relate.connect(":memory:")
    populate(conn, *graph(records))
    lookups = {
        name: conn.execute(statement("lookups"), {"name": name}).single()
        for name in ["root.test", "redirector.test", "macro.test"]
    }
    assert {n: (r["lookups"], r["verdict"]) for n, r in lookups.items()} == {
        "root.test": (8, "OK"), "redirector.test": (9, "EDGE"), "macro.test": (1, "OK"),
    }
