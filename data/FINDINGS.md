# Findings

Crawl of the Tranco top 5000 (list `382KL`, created 2026-12-09), DNS read on 2026-12-10 over TCP
from 1.1.1.1 and 8.8.8.8. Machine-readable version: `data/findings.json` (written by `make build`).

**Two results up front.** 93 of the top 5000 sites publish an SPF record whose full evaluation needs
more than 10 DNS lookups. For 51 of them, mail sent through at least one of their own direct includes
needs more than 10 of 10 allowed lookups on every check, so that check returns permerror. That is
enough to be worth looking at. The takeover angle came up empty: of 14 include targets that do not
exist, none sits under an unregistered domain, so there is nothing to redact and nothing to disclose.

## Numbers

| | |
|---|---|
| Seeds | 5000 |
| Seeds with one SPF record | 3733 |
| Seeds with no SPF record | 1237 |
| Seeds with two or more SPF records (permerror on its own) | 12 |
| Seeds that are NXDOMAIN / gave no answer after 4 tries | 13 / 5 |
| Seeds whose full evaluation needs more than 10 lookups | 93 (2.5% of seeds with SPF) |
| ...with a sender path that always needs more than 10 | 51 (87 such paths) |
| ...with a sender path that needs more than 10 only when it matches late | 38 more (69 such paths across all 93) |
| ...where the lookups past 10 come from the site's own `a`/`mx` terms or a redirect, not an include | 4 |
| Seeds at 9 or 10 lookups | 314 (8.4%) |
| DNS names in the graph / operating orgs (eTLD+1) | 8449 / 5754 |
| Include or redirect targets that are NXDOMAIN | 14, reached from 13 seeds |
| ...of those under an unregistered domain (takeover candidates) | 0 |
| Include targets with no SPF record (also permerror) | 11, reached from 10 seeds |
| Deepest include chain | 10 hops (ninjarmm.com, trendyol.com) |

A sender path is one direct include of the site. Evaluation runs left to right and stops at the first
match, so mail matched inside that include needs between `min_lookups` (everything before the include,
plus the include) and `max_lookups` (once the include is fully evaluated). `queries/senders.cypher`
returns both.

Full-evaluation counts over 10: 11 (35 seeds), 12 (16), 13 (9), 14 (9), 15 (4), 16 (1), 17 (5),
18 (3), 19 (3), 20 or more (8). The highest is meesho.com at 30, then uxfeedback.ru 28,
chordtela.com 26 and pubmatic.com 24. The highest ranked: iiko.it (#215, 11), applovin.com (#251, 14),
who.int (#267, 13), etsy.com (#349, 11).

Two examples of what the per-sender view changes:

- iiko.it lists `a mx include:iiko.ru include:amazonses.com`. Mail sent through Amazon SES needs
  11 of 10 allowed lookups on this path, on every check.
- who.int lists Microsoft 365 first (1 lookup) and `_spfincludes.who.int` second. Mail sent through
  the second needs 2 to 13 of 10 allowed lookups on this path, depending on where it matches.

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

## The one +1 that pushes the most seeds past 10

If `spf.protection.outlook.com` (Microsoft 365) added one lookup to its record, 60 more seeds would
need more than 10 lookups for a full evaluation, github.com and intuit.com among them. Next:
`_spf.salesforce.com` 47, `amazonses.com` 44, `_spf.google.com` 39, `ab.sendgrid.net` 37,
`sendgrid.net` 34, `mail.zendesk.com` 33. `make whatif VENDOR=spf.protection.outlook.com` runs it as a
transaction, lists every sender path that would need more than 10, and rolls back.

## Dangling includes worth naming

- withgoogle.com (#222, Google) includes `_spf.ip.bluestatedigital.com` and `_spf.a.bluestatedigital.com`
  as its first two terms. Both are NXDOMAIN; `bluestatedigital.com` itself exists. An evaluator that
  follows RFC 7208 returns permerror at the first term, on every check.
- npr.org (#510), mobile.de (#282), asahi.com (#2916) and 9 more include names that no longer exist.
- bakusai.com (#1607) publishes its SPF and three `google-site-verification` strings as one TXT record.
  Receivers join the strings with no space, so the record reads `include:spf-bma.mpme.jpinclude:nocla.net`
  and ends in `~allgoogle-site-verification=...`: the include target is a name that cannot exist and the
  record has no `all` term. The crawler first flagged it as a takeover candidate; it is not one, since a
  name with a colon cannot be registered, and the check now requires an LDH name.

## Checked by hand

Six findings re-checked with `dig`, outside the crawler. Port 53 over UDP to public resolvers is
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

| Finding | Command | By hand | Store |
|---|---|---|---|
| github.com needs 10 with 8 includes | `count github.com` | 9 edges + 1 own = 10 | `lookups`: 10 |
| meesho.com is the highest | `count meesho.com` | 27 edges + 3 own = 30 | `lookups`: 30 |
| uxfeedback.ru is second | `count uxfeedback.ru` | 22 edges + 6 own = 28 | `lookups`: 28 |
| who.int needs 13 | `count who.int` | 11 edges + 2 own = 13 | `lookups`: 13 |
| iiko.it via Amazon SES always needs 11 | `walk iiko.it` | `a`, `mx` (2), `iiko.ru` subtree 1 + 7 (10), `amazonses.com` (11) | `senders`: 11 to 11 |
| withgoogle.com includes two dead names | `dig +tcp TXT _spf.ip.bluestatedigital.com @1.1.1.1`, the same for `_spf.a.` and with `@8.8.8.8` | NXDOMAIN on both resolvers; `bluestatedigital.com` NOERROR | `dangling`: 2 `nxdomain` rows |

github.com matches the hand count in the contract: 8 includes, `sendgrid.net` adds
`include:ab.sendgrid.net` and `_spf.salesforce.com` adds an `exists:`. The 10-hop chain of trendyol.com
(`_u.trendyol.com._spf.dmarcla.com`, then `nb0` to `nb8`) was also walked with `walk trendyol.com`.

## What the numbers do not say

- They measure the SPF check, not delivery. What a receiver does with permerror is its own decision;
  DMARC counts it as an SPF failure, and DKIM may still carry the message.
- The separate limits on `mx` and `ptr` (10 names each) and on void lookups (2) are not modelled.
- Macro targets (`%{...}`) are opaque: each costs one lookup and nothing below it is counted.
- DNS moves. A recrawl ten minutes after the first changed 20 lines of `crawl.jsonl`, mostly flattening
  services that rotate names (`autospf.email`, `ondmarc.com`), and moved a few counts by one or two
  (`amazonses.com` 560 to 561, seeds with no SPF 1235 to 1237). The 93 and the 314 did not move.
- NXDOMAIN on NS and SOA for a registrable domain would only make it a candidate; a registry hold also
  gives NXDOMAIN. With zero candidates this did not come up.
