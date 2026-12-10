import { useEffect, useState } from 'react';
import { useRelate } from '../useRelate';
import { buildTree, meterGroups, senderRanges, type TreeNode } from '../tree';
import type { Result, Row } from '../engine/client';
import { Meter } from '../ui/Meter';
import { Tree } from '../ui/Tree';
import { Cypher } from '../ui/Cypher';
import { Card, Verdict } from '../ui/bits';

// Cells take the verdict colour; past the limit the meter turns them red itself.
const TONE: Record<string, string> = { OK: 'text-ok', EDGE: 'text-edge', PERMERROR: 'text-ink' };

const EXAMPLES = ['github.com', 'applovin.com', 'neo4j.com', 'stripe.com'];

/** Accepts what people paste: a URL, an email address, www., trailing dot. */
const normalize = (input: string) =>
  input.trim().toLowerCase().replace(/^[a-z]+:\/\//, '').replace(/^.*@/, '').split(/[/?#:\s]/)[0]!.replace(/^www\./, '').replace(/\.$/, '');

export function Check({ domain }: { domain: string }) {
  const [input, setInput] = useState(domain);
  const [active, setActive] = useState<string | null>(null);
  useEffect(() => setInput(domain), [domain]);
  const check = useRelate('check', domain);
  const result = check.data?.lookups.rows[0]?.name === domain ? check.data : undefined;

  const submit = (event: React.FormEvent) => {
    event.preventDefault();
    const name = normalize(input);
    if (/^[a-z0-9_-]+(\.[a-z0-9_-]+)+$/.test(name)) location.hash = `#/check/${name}`;
  };

  return (
    <div>
      <form onSubmit={submit} className="max-w-2xl">
        <label htmlFor="domain" className="text-sm font-medium text-ink-2">
          Preview what an SPF change does before it is published. Start with a domain.
        </label>
        <div className="mt-2 flex gap-2">
          <input
            id="domain"
            value={input}
            onChange={(e) => setInput(e.target.value)}
            onFocus={(e) => e.target.select()}
            spellCheck={false}
            autoCapitalize="none"
            inputMode="url"
            placeholder="example.com"
            className="h-12 min-w-0 flex-1 rounded-md border border-line bg-surface px-4 text-lg shadow-card outline-none placeholder:text-ink-3 focus:border-ink-2"
          />
          <button className="h-12 shrink-0 rounded-md bg-ink px-5 font-medium text-page hover:bg-ink/90">Check</button>
        </div>
        <p className="mt-2.5 flex flex-wrap gap-x-3 gap-y-1 text-sm text-ink-3">
          Try
          {EXAMPLES.filter((e) => e !== domain).map((e) => (
            <a key={e} href={`#/check/${e}`} className="text-ink-2 underline decoration-line underline-offset-4 hover:text-ink hover:decoration-ink-2">
              {e}
            </a>
          ))}
        </p>
      </form>

      <div className="mt-8">
        {check.error ? (
          <Card>
            <p className="text-fail">Could not check {domain}: {check.error}</p>
          </Card>
        ) : !result ? (
          <Card>
            <p className="text-ink-2">{check.data ? `Asking Cloudflare DNS for ${domain} and every record it includes…` : 'Starting Relate in this tab and loading the snapshot…'}</p>
          </Card>
        ) : (
          <Report result={result} active={active} onActive={setActive} />
        )}
      </div>
    </div>
  );
}

type CheckResult = Result<'check'>;

function Report({ result, active, onActive }: { result: CheckResult; active: string | null; onActive: (key: string | null) => void }) {
  const { name, lookups, verdict } = result.lookups.rows[0] as { name: string; lookups: number; verdict: string };
  const root = buildTree(name, result.record.status, result.tree.rows, lookups);
  const groups = meterGroups(root, result.senders.rows);
  const hidden = groups.reduce((s, g) => s + g.hidden, 0);
  const tone = TONE[verdict]!;

  return (
    <div className="grid gap-5 lg:grid-cols-[minmax(0,1fr)_380px] lg:gap-6">
      <Card>
        <div className="flex flex-wrap items-center gap-x-3 gap-y-1">
          <h1 className="min-w-0 truncate text-xl font-semibold tracking-tight sm:text-2xl">{name}</h1>
          <Verdict verdict={verdict} />
          <span className="text-xs text-ink-3 sm:ml-auto">
            {result.dns
              ? `live DNS · ${result.dns.names} records resolved in ${Math.round(result.dns.ms)} ms`
              : result.record.rank
                ? `Tranco #${result.record.rank} · from the snapshot`
                : 'from the snapshot'}
          </span>
        </div>

        <p className="mt-5 flex items-baseline gap-2">
          <span className={`text-6xl font-semibold tracking-tight tabular-nums sm:text-7xl ${verdict === 'PERMERROR' ? 'text-fail' : tone}`}>{lookups}</span>
          <span className="text-lg text-ink-2">of 10 allowed lookups, read to the end</span>
        </p>

        <div className="mt-5">
          <Meter groups={groups} tone={tone} active={active} onActive={onActive} />
          <p className="mt-3 flex flex-wrap gap-x-5 gap-y-1 text-xs text-ink-2">
            <span className="flex items-center gap-1.5">
              <span className={`h-3 w-2 rounded-[2px] bg-current ${tone}`} /> {lookups - hidden} in {name}'s own record
            </span>
            <span className="flex items-center gap-1.5">
              <span className={`hatch h-3 w-2 rounded-[2px] border border-current ${tone}`} /> {hidden} inside vendors' records
            </span>
            <span className="flex items-center gap-1.5">
              <span className="h-3 w-0.5 rounded-full bg-fail" /> permerror past 10
            </span>
          </p>
        </div>

        <div className="mt-6 border-t border-line pt-4">
          <div className="mb-2 flex items-baseline justify-between gap-4 text-sm text-ink-2">
            <h2 className="font-medium">Every record a receiver may evaluate, in order</h2>
            <span className="shrink-0 text-xs text-ink-3">lookups on the path</span>
          </div>
          {root.children.length > 0 ? (
            <Tree root={root} ranges={senderRanges(root, result.senders.rows)} tone={tone} active={active} onActive={onActive} />
          ) : (
            <p className="text-sm text-ink-2">{name} includes no other records.</p>
          )}
        </div>
        <Cypher runs={[result.lookups, result.senders, result.tree]} />
      </Card>

      <div className="flex flex-col gap-5">
        <Card>
          <h2 className="text-sm font-medium text-ink-2">What this means</h2>
          <div className="mt-2 space-y-3 text-[15px] leading-relaxed sm:text-base">
            {explain(name, result.record.status, lookups, verdict, root, result.senders.rows, result.dangling.rows).map((p) => (
              <p key={p}>{p}</p>
            ))}
          </div>
        </Card>

        <Card>
          <h2 className="text-sm font-medium text-ink-2">Includes that lead nowhere</h2>
          {result.dangling.rows.length === 0 ? (
            <p className="mt-2 text-sm">None. Every include ends in a record that exists.</p>
          ) : (
            <ul className="mt-2 space-y-2 text-sm">
              {result.dangling.rows.map((r) => (
                <li key={(r.path as string[]).join('>')}>
                  <span className="break-all text-ink-2">{(r.path as string[]).slice(1, -1).map((n) => `${n} → `)}</span>
                  <span className="font-medium break-all">{(r.path as string[]).at(-1)}</span>{' '}
                  <span className="text-fail">{r.status === 'nxdomain' ? 'does not exist' : 'has no SPF record'}</span>
                  {Boolean(r.redacted) && <span className="text-ink-3"> (name withheld: anyone could register it)</span>}
                </li>
              ))}
            </ul>
          )}
          <Cypher runs={[result.dangling]} />
        </Card>

        {result.record.spf && (
          <Card>
            <h2 className="text-sm font-medium text-ink-2">The record as published</h2>
            <p className="mt-2 font-mono text-[12.5px] leading-relaxed break-words text-ink-2">{result.record.spf}</p>
          </Card>
        )}
      </div>
    </div>
  );
}

const plural = (n: number, word: string) => `${n} ${word}${n === 1 ? '' : 's'}`;

function explain(name: string, status: string, lookups: number, verdict: string, root: TreeNode, senders: Row[], dangling: Row[]) {
  if (status === 'nxdomain') return [`${name} does not exist in DNS.`];
  if (status === 'no_spf') return [`${name} publishes no SPF record, so receivers cannot tell which servers may send its mail.`];
  if (status !== 'spf') return [`DNS gave no usable answer for ${name}, so its SPF record could not be read.`];

  const includes = root.children.length;
  const vendors = root.children.filter((c) => c.cost > 1);
  const out = [
    `A receiver checks SPF by reading the record left to right, following each include, and stops at the first sender that matches. It may spend 10 DNS lookups on that; past 10 the check returns permerror.`,
    `${name} lists ${plural(includes, 'include')}. Read to the end, the record needs ${lookups} lookups` +
      (vendors.length > 0
        ? `, ${lookups - includes - root.own} of them inside vendors' records: ${vendors.map((v) => `${v.name} adds ${v.cost - 1}`).join(', ')}.`
        : '.'),
  ];
  const over = senders.find((s) => (s.max_lookups as number) > 10);
  if (over) out.push(`Mail matched through ${over.sender}${over === senders.at(-1) ? '' : ' or a sender after it'} needs up to ${over.max_lookups} of 10 allowed lookups on its path, so its check can return permerror. Senders listed before it stay within 10.`);
  else if (verdict === 'PERMERROR') out.push(`Every include stays within 10, but mail that matches none of them needs ${lookups} of 10 allowed lookups and returns permerror.`);
  else if (verdict === 'EDGE') out.push(`${lookups === 10 ? 'One more lookup' : 'Two more lookups'} in any vendor's record and mail from the last sender needs 11 of 10 allowed lookups. Vendors change their records without notice.`);
  else out.push(`${plural(10 - lookups, 'lookup')} to spare on the longest path.`);
  if (dangling.length > 0) out.push(`${plural(dangling.length, 'include chain')} ${dangling.length === 1 ? 'ends' : 'end'} in a name with no SPF record. A check that reaches it returns permerror.`);
  return out;
}
