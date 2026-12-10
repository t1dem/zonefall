"""Crawl the SPF include graph of the Tranco top sites into data/crawl.jsonl.

Run from the repo root: python -m crawler.crawl
A later crawl of the same list, kept apart for build/drift.py: python -m crawler.crawl data/drift/<time> <list id>
"""

import asyncio
import hashlib
import json
import re
import sys
import urllib.request
from datetime import datetime, timezone
from pathlib import Path

import dns.asyncquery
import dns.exception
import dns.message
import dns.name
import dns.rcode
import dns.rdatatype
from publicsuffixlist import PublicSuffixList

from crawler.spf import is_macro, parse, spf_records

TOP = 5000
MAX_DEPTH = 10
# TCP, not UDP: some networks drop UDP/53 to anything but their own resolver, and long
# SPF TXT answers get truncated over UDP anyway.
RESOLVERS = ["1.1.1.1", "8.8.8.8"]
ATTEMPTS = 4
LIMIT = asyncio.Semaphore(32)
# ICANN suffixes only: the Org is who you pay a registrar for, and an unknown TLD cannot be registered.
PSL = PublicSuffixList(only_icann=True, accept_unknown=False)
HOSTNAME = re.compile(r"^[a-z0-9-]+(\.[a-z0-9-]+)+$")
DATA = Path("data")


def fetch(url):
    request = urllib.request.Request(url, headers={"User-Agent": "zonefall-crawler"})
    with urllib.request.urlopen(request, timeout=60) as response:
        return response.read().decode()


async def ask(name, rdtype, first=0):
    """Ask the resolvers in turn; the response, or None if no attempt gave NOERROR or NXDOMAIN."""
    async with LIMIT:
        for attempt in range(ATTEMPTS):
            server = RESOLVERS[(first + attempt) % len(RESOLVERS)]
            try:
                response = await dns.asyncquery.tcp(dns.message.make_query(name, rdtype), server, timeout=5)
            except (dns.exception.DNSException, OSError):
                continue
            if response.rcode() in (dns.rcode.NOERROR, dns.rcode.NXDOMAIN):
                return response
    return None


def spf_in(response):
    return spf_records([
        b"".join(rdata.strings).decode("utf-8", "replace")
        for rrset in response.answer
        if rrset.rdtype == dns.rdatatype.TXT
        for rdata in rrset
    ])


async def lookup(name):
    if is_macro(name):
        return {"status": "macro"}
    try:
        dns.name.from_text(name)
    except dns.exception.DNSException:
        return {"status": "error", "detail": "invalid name"}
    response = await ask(name, "TXT")
    if response is None:
        return {"status": "error", "detail": "no answer after retries"}
    if response.rcode() == dns.rcode.NXDOMAIN:
        return {"status": "nxdomain"}
    spfs = spf_in(response)
    if not spfs:
        # Some name servers send only part of a large TXT set in some replies (disneyplus.com),
        # so "no SPF" is believed only when the other resolver says it too.
        again = await ask(name, "TXT", first=1)
        spfs = spf_in(again) if again else spfs
    if len(spfs) > 1:
        return {"status": "error", "detail": "multiple spf records"}
    if not spfs:
        return {"status": "no_spf"}
    return {"status": "spf", "spf": spfs[0]}


def targets(record):
    if record["status"] != "spf":
        return []
    parsed = parse(record["spf"])
    return [name for _, name in parsed["includes"]] + ([parsed["redirect"]] if parsed["redirect"] else [])


async def crawl(seeds):
    """Breadth first, so every name is fetched once, at the shallowest depth it is reached."""
    records, level = {}, sorted(seeds)
    for depth in range(MAX_DEPTH + 1):
        print(f"depth {depth}: {len(level)} names", flush=True)
        for name, record in zip(level, await asyncio.gather(*map(lookup, level))):
            records[name] = record
        level = sorted({t for name in level for t in targets(records[name])} - records.keys())
        if not level:
            break
    for name in level:
        records[name] = {"status": "error", "detail": f"beyond depth {MAX_DEPTH}, not fetched"}
    return records


async def unregistered(name):
    """True when the registrable domain of a dangling name does not exist at all (NS and SOA NXDOMAIN)."""
    org = PSL.privatesuffix(name)
    # A broken record can glue terms into one name ('x.jpinclude:y.net'); a registrar only sells LDH names.
    if org is None or not HOSTNAME.match(org):
        return False
    answers = await asyncio.gather(ask(org, "NS", 0), ask(org, "SOA", 1))
    return all(a is not None and a.rcode() == dns.rcode.NXDOMAIN for a in answers)


def redacted(name):
    return "redacted-" + hashlib.sha256(name.encode()).hexdigest()[:8]


def redact(records, names):
    """Replace takeover candidates by their redacted name everywhere, including the records that include them."""
    for name in names:
        record = records.pop(name)
        records[redacted(name)] = {**record, "redacted": True, "org": redacted(record["org"])}
        term = re.compile(r"(?i)\b(include:|redirect=)" + re.escape(name) + r"\.?(?=\s|$)")
        for other in records.values():
            if other.get("spf"):
                other["spf"] = term.sub(lambda m: m.group(1) + redacted(name), other["spf"])


async def main(out=DATA, list_id=None):
    tranco = json.loads(fetch(f"https://tranco-list.eu/api/lists/{'id/' + list_id if list_id else 'date/latest'}"))
    rows = [line.split(",") for line in fetch(f"https://tranco-list.eu/download/{tranco['list_id']}/{TOP}").split()]
    ranks = {domain.lower(): int(rank) for rank, domain in rows}
    started = datetime.now(timezone.utc).isoformat(timespec="seconds")

    records = await crawl(ranks)
    for name, record in records.items():
        record.update(rank=ranks.get(name), org=None if is_macro(name) else PSL.privatesuffix(name), redacted=False)

    referrers = {}
    for name, record in records.items():
        for t in targets(record):
            referrers.setdefault(t, set()).add(name)
    dangling = sorted(t for t in referrers if records[t]["status"] == "nxdomain")
    flags = await asyncio.gather(*map(unregistered, dangling))
    candidates = [name for name, flag in zip(dangling, flags) if flag]
    print(f"{len(dangling)} dangling include targets, {len(candidates)} with an unregistered domain", flush=True)

    (out / "private").mkdir(parents=True, exist_ok=True)
    private = [
        {"name": n, "redacted": redacted(n), "org": records[n]["org"], "referrers": sorted(referrers[n])}
        for n in candidates
    ]
    (out / "private" / "takeover.json").write_text(json.dumps(private, indent=2) + "\n")
    redact(records, candidates)

    with open(out / "crawl.jsonl", "w") as file:
        for name in sorted(records):
            file.write(json.dumps({"name": name, **records[name]}, sort_keys=True) + "\n")
    meta = {
        "tranco_list_id": tranco["list_id"],
        "tranco_created_on": tranco["created_on"],
        "top": TOP,
        "crawl_started": started,
        "resolvers": RESOLVERS,
        "transport": "tcp",
        "max_depth": MAX_DEPTH,
        "names": len(records),
    }
    (out / "crawl_meta.json").write_text(json.dumps(meta, indent=2) + "\n")


if __name__ == "__main__":
    asyncio.run(main(*(Path(sys.argv[1]), sys.argv[2]) if len(sys.argv) == 3 else ()))
