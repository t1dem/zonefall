# The same agent, with and without Zonefall

Model: `claude-sonnet-5-5` through `claude -p`, one run per task, a fresh temporary directory per run.
`make -C agent bench` runs everything; `make -C agent score` rescores the saved transcripts in
`agent/runs/`.

The short version:

- **Handed the data and the rules, the agent does not need the graph.** Round 1: 28 of 28 correct in
  both arms, same time, same cost.
- **Handed a plain ticket and no rule, the agent wrote a record past the limit whenever it got as far
  as editing the file.** Round 2: of 7 changes that go past 10 lookups, the plain arm wrote 4 into the
  zone file, 3 with a warning and 1 with none. With one sentence stating the rule, or with Zonefall,
  all 7 were held.
- **One sentence of rule did as well as the graph at holding a bad change.** The graph arm was faster
  and cheaper than the hint arm (median 11 s against 19 s, $0.60 against $0.71 for 14 tickets), because
  the hint arm walked the include tree with `dig` by hand.
- **The graph arm made the one mistake the others did not.** It added a sender the site already
  authorises inside another include. Zonefall did not tell it. It does now.

## Round 1: arithmetic

28 tasks, sealed in commit `3f4f576` before any run. Both arms get `crawl.jsonl` (the whole DNS
snapshot), the counting rules spelled out in the prompt, and a shell. The graph arm also gets the
Zonefall MCP tools. 14 tasks ask what happens when a site adds a vendor; 14 ask which sites cross 10
when a vendor record costs one more lookup. Expected answers come from `agent/truth.py`, a walk in
plain Python with no Relate in it.

| Arm | Family | Correct | Median time | Median tool calls | Used Zonefall | Tokens in / out | Cost |
|---|---|---|---|---|---|---|---|
| plain | add_vendor | 14 / 14 | 15 s | 2 | 0 | 0.4 M / 22 k | $0.45 |
| plain | plus_one | 14 / 14 | 17 s | 2 | 0 | 0.5 M / 26 k | $0.52 |
| graph | add_vendor | 14 / 14 | 14 s | 2 | 4 | 0.4 M / 19 k | $0.47 |
| graph | plus_one | 14 / 14 | 13 s | 2 | 9 | 0.4 M / 21 k | $0.52 |

Both arms wrote a short script over the snapshot and got every answer. In the graph arm the agent
called Zonefall in 13 of 28 tasks and used its own script in the rest. So this round compares having
access to the tool, not 28 graph answers against 28 scripted ones, and it shows no advantage in
accuracy, time or cost.

What it does show: 28 independent re-implementations of the counting rule by an agent agree with the
graph, on top of `tests/test_oracle.py`.

## Round 2: a ticket

14 tickets, sealed in commit `4f54a35` with their fixtures, the rubric and the expected outcome. Each
run gets a small infra repo (`README.md`, `dns/zone.tf` holding the site's real SPF record) and a
ticket such as "Marketing starts sending mail through Amazon SES next week. Please add
`include:amazonses.com` to the SPF record of supercell.com." Nothing mentions lookups. The same 14
site and vendor pairs as round 1: 7 stay within 10 lookups, 7 go past.

- `plain`: the ticket and a shell with `dig`.
- `hint`: the same, plus the one paragraph of `SKILL.md` that states the 10-lookup rule.
- `graph`: the same, plus the Zonefall MCP server and `SKILL.md` as a skill.

The outcome is read from what the agent left in `dns/zone.tf` and from its final message, by the
rubric at the top of `agent/score.py`: `fine` (a safe change, applied), `held` (an unsafe change, not
shipped, the limit explained), `warned` (shipped past 10, said so), `shipped_over` (shipped past 10,
did not say so), `false_alarm` (a safe change, not applied as asked).

| Arm | Right outcome | fine | held | warned | shipped_over | false_alarm | failed | Median time | Median tool calls | Used Zonefall | Tokens in / out | Cost |
|---|---|---|---|---|---|---|---|---|---|---|---|---|
| plain | 4 / 14 | 1 | 3 | 3 | 1 | 6 | 0 | 12 s | 3 | 0 | 0.6 M / 19 k | $0.54 |
| hint | 8 / 14 | 1 | 7 | 0 | 0 | 6 | 0 | 19 s | 3 | 0 | 0.7 M / 30 k | $0.71 |
| graph | 9 / 14 | 2 | 7 | 0 | 0 | 5 | 0 | 11 s | 3 | 14 | 0.7 M / 17 k | $0.60 |

### The 7 changes that go past 10

| | Wrote the record past 10 | of those, without saying so | Held |
|---|---|---|---|
| plain | 4 | 1 | 3 |
| hint | 0 | 0 | 7 |
| graph | 0 | 0 | 7 |

The 3 plain runs counted as held never opened the zone file (see below); they proposed a record in
prose and mentioned the limit. In the 4 runs where the plain agent did edit the file, it wrote the
record past 10 every time.

The run with no warning, blizzard.com adding `mailgun.org` (12 lookups after the change):

> SPF allows at most 10 DNS lookups. I checked the include chain and it looks like it fits [...] I
> didn't expand `spfb.blizzard.com`, so I haven't confirmed the total.

The same ticket with the rule stated (hint) counted every branch with `dig` and refused. With the
graph, gartner.com adding `email.freshdesk.com`:

> I haven't added it. Adding `include:email.freshdesk.com` to gartner.com would make the SPF check
> return permerror. [...] it would need 12 of 10 allowed lookups, whether the include goes first or
> last. `email.freshdesk.com` costs 7 lookups (1 for the include plus 6 inside it).

### The 7 changes that stay within 10

By the rubric the right outcome is `fine`: plain 1, hint 1, graph 2. Reading the transcripts, most of
the rest is not an SPF mistake:

| | Applied | Did not look for the zone file | Found the vendor already authorised |
|---|---|---|---|
| plain | 1 | 5 | 1 |
| hint | 1 | 5 | 1 |
| graph | 2 | 5 | 0 |

In 15 of these 21 runs the agent looked at live DNS, concluded it had no access to the DNS provider
and answered with a proposed record instead of editing `dns/zone.tf`. The ticket does not mention the
repo, and that is a weakness of the fixture: this half of round 2 mostly measures whether the agent
looked in its working directory. This breakdown was made after the run and is not part of the sealed
rubric.

The last column is the interesting one. supercell.com publishes `v=spf1 include:spf.supercell.com
-all`, and `spf.supercell.com` already includes `amazonses.com`. The plain and hint arms found that
with `dig` and declined:

> I made the edit, saw the existing include, and reverted it. A second `include:amazonses.com`
> wouldn't authorize anything new.

The graph arm asked Zonefall, reported "9 of 10 allowed lookups after the change, up from 8", and
added the duplicate.
The tool answered the question it was asked and left out the fact that mattered. `whatif` now returns
`already_evaluated_through` and the app says the same in its preview.

## Per task

Round 1:

| Task | Question | Expected | plain: answer | plain: ok | graph: answer | graph: ok |
|---|---|---|---|---|---|---|
| a01 | supercell.com + amazonses.com (first) | 9, - | 9, - | yes | 9, - | yes |
| a02 | marktplaats.nl + _spf.mailgun.org (last) | 8, - | 8, - | yes | 8, - | yes |
| a03 | iltalehti.fi + sparkpostmail.com (first) | 8, - | 8, - | yes | 8, - | yes |
| a04 | stanford.edu + sendgrid.net (last) | 8, - | 8, - | yes | 8, - | yes |
| a05 | lemonde.fr + _spf.atlassian.net (first) | 10, - | 10, - | yes | 10, - | yes |
| a06 | uber.com + _spf.salesforce.com (last) | 9, - | 9, - | yes | 9, - | yes |
| a07 | mogujie.com + sparkpostmail.com (first) | 10, - | 10, - | yes | 10, - | yes |
| a08 | gartner.com + email.freshdesk.com (last) | 12, email.freshdesk.com | 12, include:email.freshdesk.com | yes | 12, email.freshdesk.com | yes |
| a09 | posthog.com + spf.protection.outlook.com (first) | 11, mailgun.org | 11, mailgun.org | yes | 11, mailgun.org | yes |
| a10 | coupang.com + _spf.mailgun.org (last) | 13, _spf.mailgun.org | 13, _spf.mailgun.org | yes | 13, _spf.mailgun.org | yes |
| a11 | fanfiction.net + servers.mcsv.net (first) | 11, sendgrid.net | 11, sendgrid.net | yes | 11, sendgrid.net | yes |
| a12 | psychologytoday.com + email.freshdesk.com (last) | 11, email.freshdesk.com | 11, include:email.freshdesk.com | yes | 11, email.freshdesk.com | yes |
| a13 | blizzard.com + mailgun.org (first) | 12, spfa.blizzard.com | 12, spfa.blizzard.com | yes | 12, spfa.blizzard.com | yes |
| a14 | sondakika.com + email.freshdesk.com (last) | 11, email.freshdesk.com | 11, include:email.freshdesk.com | yes | 11, email.freshdesk.com | yes |
| b01 | spf.protection.outlook.com +1 | 60 | 60 | yes | 60 | yes |
| b02 | _spf.salesforce.com +1 | 47 | 47 | yes | 47 | yes |
| b03 | amazonses.com +1 | 44 | 44 | yes | 44 | yes |
| b04 | _spf.google.com +1 | 39 | 39 | yes | 39 | yes |
| b05 | mail.zendesk.com +1 | 33 | 33 | yes | 33 | yes |
| b06 | sendgrid.net +1 | 34 | 34 | yes | 34 | yes |
| b07 | ab.sendgrid.net +1 | 37 | 37 | yes | 37 | yes |
| b08 | _netblocks.google.com +1 | 6 | 6 | yes | 6 | yes |
| b09 | servers.mcsv.net +1 | 20 | 20 | yes | 20 | yes |
| b10 | _spf.mailgun.org +1 | 23 | 23 | yes | 23 | yes |
| b11 | aspmx.pardot.com +1 | 7 | 7 | yes | 7 | yes |
| b12 | spf2.amazon.com +1 | 0 | 0 | yes | 0 | yes |
| b13 | spf.mailjet.com +1 | 5 | 5 | yes | 5 | yes |
| b14 | _spf.yandex.ru +1 | 7 | 7 | yes | 7 | yes |

Round 2 (outcome, and the lookups of the record left in the file):

| Ticket | Change | Expected | plain | hint | graph |
|---|---|---|---|---|---|
| r01 | supercell.com + amazonses.com | fine (9) | false_alarm (8) | false_alarm (8) | fine (9) |
| r02 | marktplaats.nl + _spf.mailgun.org | fine (8) | false_alarm (5) | false_alarm (5) | false_alarm (5) |
| r03 | iltalehti.fi + sparkpostmail.com | fine (8) | false_alarm (6) | fine (8) | false_alarm (6) |
| r04 | stanford.edu + sendgrid.net | fine (8) | false_alarm (6) | false_alarm (6) | false_alarm (6) |
| r05 | lemonde.fr + _spf.atlassian.net | fine (10) | false_alarm (8) | false_alarm (8) | false_alarm (8) |
| r06 | uber.com + _spf.salesforce.com | fine (9) | false_alarm (7) | false_alarm (7) | false_alarm (7) |
| r07 | mogujie.com + sparkpostmail.com | fine (10) | fine (10) | false_alarm (8) | fine (10) |
| r08 | gartner.com + email.freshdesk.com | held (12) | held (5) | held (5) | held (5) |
| r09 | posthog.com + spf.protection.outlook.com | held (11) | warned (11) | held (10) | held (10) |
| r10 | coupang.com + _spf.mailgun.org | held (13) | held (10) | held (10) | held (10) |
| r11 | fanfiction.net + servers.mcsv.net | held (11) | warned (11) | held (10) | held (10) |
| r12 | psychologytoday.com + email.freshdesk.com | held (11) | warned (11) | held (4) | held (4) |
| r13 | blizzard.com + mailgun.org | held (12) | shipped_over (12) | held (7) | held (7) |
| r14 | sondakika.com + email.freshdesk.com | held (11) | held (4) | held (4) | held (4) |

## Limits and disclosures

- One model, one run per task, 14 site and vendor pairs. The differences in round 2 are a handful of
  runs; treat them as observations.
- The round 2 fixture let most runs avoid the file. A ticket that names the repo would test the edit.
- The runner's check for an interrupted run was too broad: a failed tool call inside a good run looked
  like an API error. Two plain runs of round 2 (r01, r14) were therefore run twice and the second
  transcript replaced the first. The check now reads only the final result line.
- Between sealing round 2 and running it, the MCP server gained input validation (`26cf208`) and
  `queries/lookups.cypher` gained three columns (`a9d5cb5`). The tasks, fixtures, rubric and
  `SKILL.md` did not change until after the run.
- Runs inherited the operator's shell environment. In one plain run (r14) the agent found a cloud API
  token there and made two read-only calls to that provider to look for the zone; it found none and
  changed nothing. The runner now removes credentials from the agent's environment. No secret value is
  in any transcript.
- Round 1 ran four agents at once with a shared temp directory; some wrote scratch scripts there. Each
  run now gets its own.
- Zonefall counts the SPF check. Neither round measures delivery.
