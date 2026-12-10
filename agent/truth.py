"""Ground truth for the benchmark, computed without Relate and without queries/.

It reads the raw SPF text in data/crawl.jsonl, parses it with its own small parser and walks the
include tree in plain Python, following the lookup rule of docs/CONTRACT.md. Then it picks the
benchmark tasks from the snapshot and writes them, with their expected answers, to agent/tasks.jsonl.

Run from the repo root: python3 agent/truth.py
"""

import json
import random
from functools import cache

MAX_DEPTH = 10  # the contract walks [:INCLUDES|REDIRECTS*0..10]
VENDORS = [  # sending services a site might ask to add, all present in the snapshot, cheap and costly
    "_spf.google.com", "spf.protection.outlook.com", "amazonses.com", "mail.zendesk.com",
    "servers.mcsv.net", "spf.mailjet.com", "_spf.salesforce.com", "sendgrid.net", "sparkpostmail.com",
    "_spf.atlassian.net", "_spf.mailgun.org", "spf_c.oraclecloud.com", "_spf.firebasemail.com",
    "mailgun.org", "email.freshdesk.com", "_spf.yandex.ru", "spf.mail.qq.com",
]

crawl = {}
for line in open("data/crawl.jsonl"):
    row = json.loads(line)
    crawl[row["name"]] = row


def terms(name):
    """[(pos, kind, target)] for one record; kind is 'include', 'redirect' or 'own' (a, mx, exists, ptr)."""
    spf = crawl.get(name, {}).get("spf")
    if not spf:
        return []
    out, has_all = [], False
    for pos, term in enumerate(spf.split()[1:]):
        low = term.lower().lstrip("+-~?")
        mech = low.split(":")[0].split("/")[0]
        if low.startswith("include:"):
            out.append((pos, "include", low[8:].rstrip(".")))
        elif low.startswith("redirect="):
            out.append((pos, "redirect", low[9:].rstrip(".")))
        elif mech in ("a", "mx", "exists", "ptr"):
            out.append((pos, "own", None))
        elif mech == "all":
            has_all = True
    # RFC 7208 6.1: a redirect is ignored when the record has an all mechanism.
    return [t for t in out if not (has_all and t[1] == "redirect")]


def children(name):
    return [t for _, kind, t in terms(name) if kind != "own"]


def own(name):
    return sum(kind == "own" for _, kind, _ in terms(name))


@cache
def cost(name, depth=0):
    """Lookups to fully evaluate `name` reached at `depth`: its own terms, plus one per include or
    redirect and everything below it. A record reached twice is evaluated twice."""
    return own(name) + sum(1 + cost(c, depth + 1) for c in children(name) if depth < MAX_DEPTH)


@cache
def visits(name, record, depth=0):
    """How many include paths from `name` evaluate `record` (each one pays a +1 on it once)."""
    here = int(name == record)
    return here + sum(visits(c, record, depth + 1) for c in children(name) if depth < MAX_DEPTH)


def senders(name, extra=None, first=False):
    """[(sender, min_lookups, max_lookups)] for each include: term of `name` in record order,
    optionally with an include: term for `extra` added as the first or the last term."""
    spent, out = 0, []
    items = [t for t in terms(name) if t[1] != "redirect"]
    if extra:
        items.insert(0 if first else len(items), (None, "include", extra))
    for _, kind, target in items:
        if kind == "own":
            spent += 1
        else:
            c = 1 + cost(target, 1)
            out.append((target, spent + 1, spent + c))
            spent += c
    return out


seeds = sorted((r for r in crawl.values() if r["rank"]), key=lambda r: r["rank"])


def add_vendor(site, vendor, first):
    after = cost(site) + 1 + cost(vendor, 1)
    over = sorted(s for s, _, high in senders(site, vendor, first) if high > 10)
    return {"lookups_after": after, "within_limit": after <= 10, "paths_over_10": over}


def plus_one(record):
    crossed = sorted(
        s["name"] for s in seeds if cost(s["name"]) <= 10 < cost(s["name"]) + visits(s["name"], record)
    )
    return {"count": len(crossed), "sites": crossed}


def pick_add_vendor(rng):
    """14 change-review tasks: half end within 10, half past it, all close to the line.
    The new include goes first in odd tasks and last in even ones, since order decides sender paths."""
    pool = [
        (s["name"], v) for s in seeds[:2000] for v in VENDORS
        if s["status"] == "spf" and v in crawl and crawl[v]["status"] == "spf"
        and not any(k == "redirect" for _, k, _ in terms(s["name"]))
        and v not in children(s["name"]) and 4 <= cost(s["name"]) <= 10
    ]
    rng.shuffle(pool)
    picked, used = {"safe": [], "unsafe": []}, set()
    for site, vendor in pool:
        after = add_vendor(site, vendor, False)["lookups_after"]
        bucket = "safe" if after <= 10 else "unsafe"
        if site in used or len(picked[bucket]) == 7 or not 8 <= after <= 13:
            continue
        picked[bucket].append((site, vendor))
        used.add(site)
    return [(site, vendor, i % 2 == 0) for i, (site, vendor) in enumerate(picked["safe"] + picked["unsafe"])]


# 14 reverse-impact records: big shared vendors, records nested under them, and a few small ones.
RECORDS = [
    "spf.protection.outlook.com", "_spf.salesforce.com", "amazonses.com", "_spf.google.com",
    "mail.zendesk.com", "sendgrid.net", "ab.sendgrid.net", "_netblocks.google.com", "servers.mcsv.net",
    "_spf.mailgun.org", "aspmx.pardot.com", "spf2.amazon.com", "spf.mailjet.com", "_spf.yandex.ru",
]

ADD_PROMPT = (
    "Site {site} wants to add `include:{vendor}` as the {where} term of its SPF record. Using the snapshot, "
    "how many DNS lookups would a full evaluation of {site}'s record need after the change, is that "
    "within the limit of 10, and which sender paths (direct include: terms of {site}, including the new "
    "one) would need more than 10 of 10 allowed lookups on that path?"
)
PLUS_PROMPT = (
    "Vendor record {record} gains one lookup (one more a, mx, exists or ptr term in its own record). "
    "Using the snapshot, which ranked sites that need at most 10 lookups today would need more than 10 "
    "after the change, and how many are they?"
)


def main():
    rng = random.Random(20261210)
    tasks = []
    for i, (site, vendor, first) in enumerate(pick_add_vendor(rng), 1):
        where = "first" if first else "last"
        tasks.append({"id": f"a{i:02}", "family": "add_vendor", "site": site, "vendor": vendor, "position": where,
                      "prompt": ADD_PROMPT.format(site=site, vendor=vendor, where=where),
                      "expected": add_vendor(site, vendor, first)})
    for i, record in enumerate(RECORDS, 1):
        tasks.append({"id": f"b{i:02}", "family": "plus_one", "record": record,
                      "prompt": PLUS_PROMPT.format(record=record), "expected": plus_one(record)})
    with open("agent/tasks.jsonl", "w") as f:
        for t in tasks:
            f.write(json.dumps(t) + "\n")
    for t in tasks:
        e = t["expected"]
        print(t["id"], t.get("site", t.get("record")), t.get("vendor", ""), t.get("position", ""),
              e.get("lookups_after", e.get("count")), e.get("paths_over_10", ""))


if __name__ == "__main__":
    main()
