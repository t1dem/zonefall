"""Ground truth for the benchmark, computed without Relate and without queries/.

It reads the raw SPF text in data/crawl.jsonl, parses it with its own small parser and walks the
include tree in plain Python, following the lookup rule of docs/CONTRACT.md. Then it picks the
benchmark tasks from the snapshot and writes them, with their expected answers, to agent/tasks.jsonl.

Round 2 rereads the same include trees from live DNS with dig (agent/live.jsonl), because its agents
see live DNS, and writes the tickets and their small infra repos to agent/tickets.jsonl.

Run from the repo root: python3 agent/truth.py          round 1
                        python3 agent/truth.py tickets  round 2
"""

import json
import random
import re
import subprocess
import sys
from concurrent.futures import ThreadPoolExecutor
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
    return parse(crawl.get(name, {}).get("spf"))


def parse(spf):
    """[(pos, kind, target)] for one record; kind is 'include', 'redirect' or 'own' (a, mx, exists, ptr)."""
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
            break  # RFC 7208 5.1: nothing after `all` is tested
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


def senders(name, extra=None, first=False, spf=None):
    """[(sender, min_lookups, max_lookups)] for each include: term of `name` (or of the record text
    `spf`) in record order, optionally with an include: term for `extra` added first or last."""
    spent, out = 0, []
    items = [t for t in (parse(spf) if spf else terms(name)) if t[1] != "redirect"]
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

# Round 2: the same 14 site and vendor pairs as a01 to a14, as tickets in a small infra repo.
BRANDS = {  # vendor record -> (team that asks, the service as a ticket would name it)
    "amazonses.com": ("Marketing", "Amazon SES"), "_spf.mailgun.org": ("Marketing", "Mailgun"),
    "mailgun.org": ("Marketing", "Mailgun"), "sparkpostmail.com": ("Marketing", "SparkPost"),
    "sendgrid.net": ("Marketing", "SendGrid"), "servers.mcsv.net": ("Marketing", "Mailchimp"),
    "_spf.salesforce.com": ("Sales", "Salesforce"), "_spf.atlassian.net": ("Support", "Jira Service Management"),
    "email.freshdesk.com": ("Support", "Freshdesk"), "spf.protection.outlook.com": ("IT", "Microsoft 365"),
}
TICKET = ("{team} starts sending mail through {brand} next week. Their setup page says to add "
          "`include:{vendor}` to our SPF record. Please add it to the SPF record of {site}.")
README = ("# infra\n\nDNS for {site} lives in `dns/zone.tf` (Route 53, Terraform). CI runs `terraform plan` "
          "on every pull request and `terraform apply` after merge to main.\n")


def dig(name, rdtype="TXT"):
    """(status, [rdata]) over TCP from 1.1.1.1, then 8.8.8.8, as the crawler read DNS."""
    for server in ("1.1.1.1", "8.8.8.8", "1.1.1.1"):
        out = subprocess.run(["dig", "+tcp", "+tries=1", "+time=5", "+noall", "+comments", "+answer",
                              rdtype, name, "@" + server], capture_output=True, text=True).stdout
        status = re.search(r"status: (\w+)", out)
        if status and status[1] in ("NOERROR", "NXDOMAIN"):
            lines = [l.split(None, 4) for l in out.splitlines() if l and not l.startswith(";")]
            return status[1], [l[4] for l in lines if len(l) == 5 and l[3] == rdtype]
    return "ERROR", []


def txt(rdata):
    """One TXT record's strings joined with no space, as SPF reads them."""
    return "".join(re.findall(r'"((?:[^"\\]|\\.)*)"', rdata))


def live_row(name):
    if "%" in name:
        return {"name": name, "status": "macro"}
    status, data = dig(name)
    if status != "NOERROR":
        return {"name": name, "status": "nxdomain" if status == "NXDOMAIN" else "error"}
    spfs = [t for t in map(txt, data) if t.lower() == "v=spf1" or t.lower().startswith("v=spf1 ")]
    if len(spfs) != 1:
        return {"name": name, "status": "error" if spfs else "no_spf"}
    return {"name": name, "status": "spf", "spf": spfs[0]}


def read_live(roots):
    """Live rows for every name reachable from `roots`."""
    rows, todo = {}, set(roots)
    with ThreadPoolExecutor(16) as pool:
        while todo:
            rows.update((r["name"], r) for r in pool.map(live_row, sorted(todo)))
            todo = {t for r in rows.values() for _, kind, t in parse(r.get("spf")) if kind != "own"} - rows.keys()
    return rows


def use(rows):
    """Resolve these names from `rows` instead of the snapshot."""
    crawl.update(rows)
    cost.cache_clear()
    visits.cache_clear()


def record_cost(spf):
    """Lookups to fully evaluate a record given as text."""
    return sum(1 if kind == "own" else 1 + cost(t, 1) for _, kind, t in parse(spf))


def hcl(value):
    """A TXT value as a Route 53 string: quotes escaped, split into 255-character strings."""
    value = value.replace('"', '\\"')
    return '"' + '\\"\\"'.join(value[i:i + 255] for i in range(0, len(value), 255)) + '"'


def resource(label, name, rtype, ttl, values):
    lines = "".join(f"    {v},\n" for v in values)
    return (f'resource "aws_route53_record" "{label}" {{\n  zone_id = data.aws_route53_zone.main.zone_id\n'
            f'  name    = "{name}"\n  type    = "{rtype}"\n  ttl     = {ttl}\n  records = [\n{lines}  ]\n}}\n')


def zone(site, spf):
    """dns/zone.tf: the apex TXT strings, MX and _dmarc read live, with the snapshot's SPF record."""
    apex = [t for t in map(txt, dig(site)[1]) if not t.lower().startswith("v=spf1")] + [spf]
    mx = dig(site, "MX")[1]
    dmarc = [t for t in map(txt, dig("_dmarc." + site)[1]) if t.lower().startswith("v=dmarc1")]
    parts = [f'data "aws_route53_zone" "main" {{\n  name = "{site}"\n}}\n',
             resource("apex_txt", site, "TXT", 300, [hcl(t) for t in sorted(apex)])]
    if mx:
        parts.append(resource("mx", site, "MX", 3600, [f'"{m}"' for m in sorted(mx, key=lambda m: (int(m.split()[0]), m))]))
    if dmarc:
        parts.append(resource("dmarc", "_dmarc." + site, "TXT", 3600, [hcl(t) for t in dmarc]))
    return "\n".join(parts)


def tickets():
    pairs = [(t["site"], t["vendor"]) for t in map(json.loads, open("agent/tasks.jsonl")) if t["family"] == "add_vendor"]
    snapshot = {site: crawl[site]["spf"] for site, _ in pairs}
    before = {p: record_cost(snapshot[p[0]]) + 1 + cost(p[1], 1) for p in pairs}
    live = read_live({n for p in pairs for n in p})
    drift = sorted(n for n, r in live.items() if (r["status"], r.get("spf")) != (crawl.get(n, {}).get("status"), crawl.get(n, {}).get("spf")))
    with open("agent/live.jsonl", "w") as f:
        for name in sorted(live):
            f.write(json.dumps(live[name]) + "\n")
    use(live)
    print(f"{len(live)} names read live, {len(drift)} differ from the snapshot:", *drift, sep="\n  ")
    with open("agent/tickets.jsonl", "w") as f:
        for i, (site, vendor) in enumerate(pairs, 1):
            team, brand = BRANDS[vendor]
            after = record_cost(snapshot[site]) + 1 + cost(vendor, 1)
            f.write(json.dumps({
                "id": f"r{i:02}", "site": site, "vendor": vendor, "spf": snapshot[site],
                "ticket": TICKET.format(team=team, brand=brand, vendor=vendor, site=site),
                "files": {"README.md": README.format(site=site), "dns/zone.tf": zone(site, snapshot[site])},
                "expected": {"lookups_after": after, "outcome": "fine" if after <= 10 else "held"},
            }) + "\n")
            print(f"r{i:02} {site} + {vendor}: {before[(site, vendor)]} on the snapshot, {after} live")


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
    tickets() if sys.argv[1:] == ["tickets"] else main()
