---
name: zonefall
description: Check an SPF change against the 10-lookup limit before it is published. Use before editing an SPF record (a TXT record starting with v=spf1) or a DNS zone, Terraform, Pulumi or CloudFormation file that holds one; when someone asks whether adding an email vendor's include: is safe; and when a vendor's SPF record changes and you need to know which sites it affects.
---

# Zonefall

Zonefall is a Relate graph of the SPF include trees of the Tranco top 5000 sites, read from DNS on
2026-12-10. It is served by the `zonefall` MCP server with two tools, `query` and `whatif`.

An SPF check may spend at most 10 DNS lookups (RFC 7208 4.6.4). Each `include:` and `redirect=` costs
one, so do `a`, `mx`, `exists` and `ptr`, in the record and in every record it pulls in, and a record
reached twice is counted twice. Past 10 the check returns permerror. Evaluation runs left to right,
so each sender path (one direct `include:` of the site) has a range: `min_lookups` if the mail matches
right at that include, `max_lookups` once the include is fully evaluated.

## Which tool answers which question

| Question | Call |
|---|---|
| How many lookups does this domain need, is it over 10? | `query` `lookups` with `name` |
| Which sender paths of this domain can go past 10? | `query` `senders` with `name` |
| Which chain spends the lookups, is any target dead? | `query` `tree`, `dangling` with `name` |
| Which of the top sites use this vendor record? | `query` `radius` with `name` |
| Which of them never name it, and through what does it arrive? | `query` `hidden_dependents` with `name` |
| Through which chain does site S reach record V? | `query` `paths` with `seed=S`, `name=V` |
| What if site S adds `include:V`? | `whatif` `change=add_include`, `site=S`, `record=V`, `position=first` or `last` |
| What if vendor record V gains one lookup? | `whatif` `change=plus_one`, `record=V` (read-only cross-check: `query` `breaks_if_plus_one`) |
| Which sites are already over 10, or at 9 to 10? | `query` `over_limit`, `on_edge` |

`whatif` writes the change inside a transaction, runs the same named queries on the changed graph,
rolls back and reports `store_unchanged: true` (sha256 of the store before and after).

## Before you edit an SPF record

1. Run `whatif` with `add_include` for the vendor you are adding, at the position you will put it.
   `after.lookups` is the new total; `senders_after` lists every sender path with its range. If the
   result has `already_evaluated_through`, the site already authorises that vendor inside another
   include: say so and do not add it a second time.
2. If the total is over 10, say which sender paths need more than 10 and by how much, then propose a
   fix: drop an include nobody sends through, put the main sender first, or replace a vendor include
   with its IP ranges if the vendor documents them.
3. If the site is not in the snapshot, `whatif` reports it. Count the record yourself with `dig`, and
   take each vendor's cost from `query lookups name=<vendor>`: adding `include:V` costs 1 plus that.

The snapshot can be days old. For a decision that matters, confirm the final record with
`dig +short TXT <name>` and recount the terms you changed.

## How to say it

Say "needs 11 of 10 allowed lookups on this path" and "returns permerror". Do not say mail "breaks",
"stops" or "goes to spam": Zonefall measures the SPF check, not delivery. DKIM can still carry a
message whose SPF check returns permerror.
