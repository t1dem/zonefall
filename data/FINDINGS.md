# Findings

Crawl of the Tranco top 5000 (list `382KL`, created 2026-12-09), DNS read on 2026-12-10 over TCP
from 1.1.1.1 and 8.8.8.8. Machine-readable version: `data/findings.json` (written by `make build`).

**Two results up front.** 93 of the top 5000 sites already publish an SPF record that needs more than
10 DNS lookups, which is a PermError under RFC 7208. That is enough to be worth looking at.
The takeover angle came up empty: of 14 include targets that do not exist, none sits under an
unregistered domain, so there is nothing to redact and nothing to disclose.

## Numbers

| | |
|---|---|
| Seeds | 5000 |
| Seeds with one SPF record | 3733 |
| Seeds with no SPF record | 1237 |
| Seeds with two or more SPF records (a PermError of its own) | 12 |
| Seeds that are NXDOMAIN / gave no answer after 4 tries | 13 / 5 |
| Seeds over 10 lookups (PERMERROR) | 93 (2.5% of seeds with SPF) |
| Seeds at 9 or 10 lookups (EDGE) | 314 (8.4%) |
| DNS names in the graph / operating orgs (eTLD+1) | 8449 / 5754 |
| Include or redirect targets that are NXDOMAIN | 14, reached from 13 seeds |
| ...of those under an unregistered domain (takeover candidates) | 0 |
| Include targets with no SPF record (also a PermError) | 11, reached from 10 seeds |
| Deepest include chain | 10 hops (ninjarmm.com, trendyol.com) |

Lookups over the limit, by count: 11 (35 seeds), 12 (16), 13 (9), 14 (9), 15 (4), 16 (1), 17 (5),
18 (3), 19 (3), 20 or more (8). The worst is meesho.com at 30, then uxfeedback.ru 28,
chordtela.com 26 and pubmatic.com 24. The highest ranked over the limit are iiko.it (#215, 11),
applovin.com (#251, 14), who.int (#267, 13) and etsy.com (#349, 11).

## Top 20 vendor records by reverse radius

Seeds whose SPF tree reaches the record, at any depth.

| # | Record | Seeds |
|---|---|---|
| 1 | `_spf.google.com` | 1131 |
| 2 | `spf.protection.outlook.com` | 760 |
| 3 | `amazonses.com` | 561 |
| 4 | `mail.zendesk.com` | 493 |
| 5 | `_spf.salesforce.com` | 373 |
| 6 | `ab.sendgrid.net` | 311 |
| 7 | `sendgrid.net` | 302 |
| 8 | `servers.mcsv.net` | 191 |
| 9 | `spf.mandrillapp.com` | 187 |
| 10 | `_spf1.mailgun.org` | 165 |
| 11 | `_spf2.mailgun.org` | 165 |
| 12 | `_spf.mailgun.org` | 157 |
| 13 | `_spf.eu.mailgun.org` | 154 |
| 14 | `%{ir}.%{v}.%{d}.spf.has.pphosted.com` (macro) | 142 |
| 15 | `mailgun.org` | 140 |
| 16 | `mktomail.com` | 124 |
| 17 | `%{i}._ip.%{h}._ehlo.%{d}._spf.vali.email` (macro) | 105 |
| 18 | `stspg-customer.com` | 96 |
| 19 | `et._spf.pardot.com` | 83 |
| 20 | `spf.mailjet.com` | 63 |

## The one +1 that breaks the most

If `spf.protection.outlook.com` (Microsoft 365) added one lookup to its record, 60 more seeds would
cross 10, github.com and intuit.com among them. Next: `_spf.salesforce.com` 47, `amazonses.com` 44,
`_spf.google.com` 39, `ab.sendgrid.net` 37, `sendgrid.net` 34, `mail.zendesk.com` 33.
`make whatif VENDOR=spf.protection.outlook.com` runs it as a transaction and rolls it back.

## Dangling includes worth naming

- withgoogle.com (#222, Google) includes `_spf.ip.bluestatedigital.com` and `_spf.a.bluestatedigital.com`
  as its first two terms. Both are NXDOMAIN; `bluestatedigital.com` itself exists. A strict RFC 7208
  evaluator returns PermError at the first term, for every message.
- npr.org (#510), mobile.de (#282), asahi.com (#2916) and 9 more include names that no longer exist.
- bakusai.com (#1607) publishes its SPF and three `google-site-verification` strings as one TXT record.
  Receivers join the strings with no space, so the record reads `include:spf-bma.mpme.jpinclude:nocla.net`
  and ends in `~allgoogle-site-verification=...`: the include target is a name that cannot exist and the
  record has no `all` term. The crawler first flagged it as a takeover candidate; it is not one, since a
  name with a colon cannot be registered, and the check now requires an LDH name.

## Checked by hand

Five findings re-checked with `dig`, outside the crawler. Port 53 over UDP to public resolvers is
blocked on the network this ran on, hence `+tcp`. This shell function prints an SPF tree with each
record's own lookups (`a`, `mx`, `ptr`, `exists`):

```bash
walk() {
  # dig prints a long TXT record as several quoted strings; SPF joins them with no space.
  local spf=$(dig +tcp +short TXT "$1" @1.1.1.1 | grep -i '^"v=spf1' | sed 's/" "//g; s/"//g')
  local own=$(echo "$spf" | tr ' ' '\n' | grep -ciE '^[-+~?]?(a|mx|ptr|exists)([:/]|$)')
  echo "$2$1: $own own | ${spf:-<no spf>}" | cut -c1-200
  for t in $(echo "$spf" | tr ' ' '\n' | grep -iE '^[-+~?]?(include:|redirect=)' | sed -E 's/^[-+~?]?(include:|redirect=)//I'); do walk "$t" "$2  "; done
}
count() { walk "$1" "" | awk -F': ' '{split($2, a, " "); own += a[1]; n++} END {print n - 1 " edges + " own " own = " n - 1 + own}'; }
```

| Finding | Command | By hand | Store (`make query Q=lookups NAME=...`) |
|---|---|---|---|
| github.com is on the edge with 8 includes | `count github.com` | 9 edges + 1 own = 10 | 10, EDGE |
| meesho.com is the worst seed | `count meesho.com` | 27 edges + 3 own = 30 | 30, PERMERROR |
| uxfeedback.ru is second | `count uxfeedback.ru` | 22 edges + 6 own = 28 | 28, PERMERROR |
| who.int is over the limit | `count who.int` | 11 edges + 2 own = 13 | 13, PERMERROR |
| withgoogle.com includes two dead names | `dig +tcp TXT _spf.ip.bluestatedigital.com @1.1.1.1` and the same for `_spf.a.` and `@8.8.8.8` | NXDOMAIN on both resolvers; `bluestatedigital.com` NOERROR | 2 `nxdomain` rows from `dangling` |

github.com matches the hand count in the contract: 8 includes, `sendgrid.net` adds
`include:ab.sendgrid.net` and `_spf.salesforce.com` adds an `exists:`. The 10-hop chain of trendyol.com
(`_u.trendyol.com._spf.dmarcla.com` then `nb0` to `nb8`) was also walked with `walk trendyol.com`.

## What the numbers do not say

- They count the worst case: every term evaluated. A receiver that finds a match early may never hit
  the limit, so "over 10" means the record is invalid, not that every message fails.
- The separate limits on `mx` and `ptr` (10 names each) and on void lookups (2) are not modelled.
- Macro targets (`%{...}`) are opaque: each costs one lookup and nothing below it is counted.
- DNS moves. A recrawl ten minutes after the first changed 20 lines of `crawl.jsonl`, mostly flattening
  services that rotate names (`autospf.email`, `ondmarc.com`), and moved a few counts by one or two
  (`amazonses.com` 560 to 561, seeds with no SPF 1235 to 1237). Over-limit (93) and edge (314) did not move.
- NXDOMAIN on NS and SOA for a registrable domain would only make it a candidate; a registry hold also
  gives NXDOMAIN. With zero candidates this did not come up.
