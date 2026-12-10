import { useEffect, useState } from 'react';
import { useRelate } from '../useRelate';
import { buildTree, meterGroups, senderRanges, type TreeNode } from '../tree';
import type { Result, Row } from '../engine/client';
import { parseDomain } from '../domain';
import { href } from '../route';
import { Meter, plural, toneOf } from '../ui/Meter';
import { Tree } from '../ui/Tree';
import { Cypher } from '../ui/Cypher';
import { Heading, Name, Verdict } from '../ui/bits';
import { AddPreview } from './AddPreview';

const EXAMPLES = ['github.com', 'meesho.com', 'neo4j.com', 'who.int'];

export function Check({ domain, add, first }: { domain: string; add: string | null; first: boolean }) {
  const [input, setInput] = useState(domain);
  const [problem, setProblem] = useState<string | null>(null);
  const [active, setActive] = useState<string | null>(null);
  // The name whose snapshot record the user asked to replace with a live DNS answer.
  const [fresh, setFresh] = useState<string | null>(null);
  useEffect(() => {
    setInput(domain);
    setProblem(null);
    setFresh(null);
  }, [domain]);
  // A link that writes the name another way (a URL, www., upper case) goes to its DNS form.
  useEffect(() => {
    const parsed = parseDomain(domain);
    if ('name' in parsed && parsed.name !== domain) location.replace(href('check', parsed.name, { add, at: first ? 'first' : null }));
  }, [domain, add, first]);
  const check = useRelate('check', domain, fresh === domain);
  const result = check.data?.lookups.rows[0]?.name === domain ? check.data : undefined;

  const submit = (event: React.FormEvent) => {
    event.preventDefault();
    const parsed = parseDomain(input);
    if ('error' in parsed) setProblem(parsed.error);
    else location.hash = href('check', parsed.name);
  };

  return (
    <div>
      <form onSubmit={submit} className="flex flex-wrap items-center gap-x-5 gap-y-2" noValidate>
        <label htmlFor="domain" className="sr-only">
          Domain to check
        </label>
        <div className="flex w-full max-w-xl gap-2">
          <input
            id="domain"
            value={input}
            onChange={(e) => (setInput(e.target.value), setProblem(null))}
            onFocus={(e) => e.target.select()}
            spellCheck={false}
            autoCapitalize="none"
            autoComplete="off"
            inputMode="url"
            maxLength={300}
            placeholder="example.com"
            aria-invalid={problem ? true : undefined}
            aria-describedby={problem ? 'domain-problem' : undefined}
            className="h-11 min-w-0 flex-1 rounded-md border border-line bg-surface px-3.5 font-mono text-base placeholder:text-ink-3 sm:text-[15px] focus:border-ink-3 focus-visible:outline-none"
          />
          <button className="h-11 shrink-0 rounded-md bg-ink px-5 font-medium text-page hover:bg-ink-2">Check</button>
        </div>
        <p className="flex flex-wrap gap-x-3 gap-y-1 text-sm text-ink-3">
          {EXAMPLES.filter((e) => e !== domain).map((e) => (
            <a key={e} href={href('check', e)} className="font-mono text-[13px] text-ink-2 underline decoration-line underline-offset-4 hover:text-ink">
              {e}
            </a>
          ))}
        </p>
      </form>
      {problem && (
        <p id="domain-problem" role="alert" className="mt-2 text-sm text-fail">
          {problem}
        </p>
      )}

      <div className={`mt-7 transition-opacity ${check.loading && result ? 'opacity-60' : ''}`}>
        {check.error ? (
          <p role="alert" className="max-w-2xl text-lg text-fail">
            {check.error}
          </p>
        ) : !result ? (
          <p className="text-ink-3">{check.data ? `Asking Cloudflare DNS for ${domain} and every record it includes…` : 'Starting Relate in this tab and loading the snapshot…'}</p>
        ) : (
          <Report result={result} add={add} first={first} active={active} onActive={setActive} onRefresh={check.loading ? null : () => setFresh(domain)} />
        )}
      </div>
    </div>
  );
}

type CheckResult = Result<'check'>;

type Lookups = { name: string; status: string; lookups: number; opaque: number; dangling: number; verdict: string };

function Report({
  result,
  add,
  first,
  active,
  onActive,
  onRefresh,
}: {
  result: CheckResult;
  add: string | null;
  first: boolean;
  active: string | null;
  onActive: (key: string | null) => void;
  onRefresh: (() => void) | null;
}) {
  const { name, lookups, opaque, dangling, verdict } = result.lookups.rows[0] as Lookups;
  const { status, rank, spf } = result.record;
  const root = buildTree(name, status, result.tree.rows, lookups);
  const groups = meterGroups(root, result.senders.rows);
  const hidden = groups.reduce((s, g) => s + g.hidden, 0);
  const source =
    (rank ? `Tranco #${rank} · ` : '') +
    (result.dns
      ? `live DNS · ${plural(result.dns.names, 'record')} in ${Math.round(result.dns.ms)} ms${result.dns.unresolved ? ` · ${result.dns.unresolved} could not be read` : ''}`
      : result.live
        ? 'live DNS · read earlier in this tab'
        : 'snapshot');

  const title = (
    <div className="flex flex-wrap items-baseline gap-x-4 gap-y-1">
      <h1 className="min-w-0 font-mono text-2xl font-semibold tracking-tight [overflow-wrap:anywhere] sm:text-[28px]"><Name name={name} /></h1>
      <Verdict verdict={verdict} lookups={lookups} />
      <span className="text-xs text-ink-3 sm:ml-auto">{source}</span>
    </div>
  );
  if (status !== 'spf') {
    return (
      <section className="max-w-3xl">
        {title}
        <p className="mt-6 text-2xl leading-snug text-ink-2">{statusLine(name, status, result.several)}</p>
        {!result.live && result.snapshot && (
          <div className="mt-5 flex flex-wrap items-center gap-x-4 gap-y-3 text-[15px] text-ink-3">
            <p>
              Read from the DNS snapshot of {new Date(result.snapshot).toLocaleDateString('en-GB', { day: 'numeric', month: 'short', year: 'numeric' })}. Some name servers give different answers from
              one read to the next.
            </p>
            <button
              onClick={onRefresh ?? undefined}
              disabled={!onRefresh}
              className="h-10 shrink-0 rounded-md border border-line bg-sunk px-4 text-sm font-medium text-ink hover:border-ink-3 disabled:opacity-60"
            >
              {onRefresh ? 'Ask DNS now' : 'Asking DNS…'}
            </button>
          </div>
        )}
        <Cypher runs={[result.lookups]} />
      </section>
    );
  }

  return (
    <div className="grid gap-10 lg:grid-cols-[minmax(0,1fr)_minmax(340px,30%)] lg:gap-0">
      <section className="min-w-0 lg:pr-8">
        {title}
        <p className="mt-4 flex flex-wrap items-baseline gap-x-3">
          <span className={`text-[80px] leading-none font-semibold tracking-tighter tabular-nums sm:text-[104px] ${lookups > 10 ? 'text-fail' : toneOf(lookups)}`}>{lookups}</span>
          <span className="text-lg text-ink-2">of 10 allowed lookups, read to the end</span>
        </p>
        {dangling > 0 && (
          <p className="mt-3 max-w-2xl text-[15px] leading-relaxed text-fail">
            {dangling === 1 ? 'An include chain ends' : `${dangling} include chains end`} in a name that does not exist or has no SPF record. A check that reaches one returns
            permerror, whatever the count.
          </p>
        )}
        {opaque > 0 && (
          <p className="mt-3 max-w-2xl text-[15px] leading-relaxed text-ink-2">
            {opaque === 1 ? 'One include uses' : `${opaque} includes use`} an SPF macro, filled in from each message. Each counts as one lookup here and can cost more, so {lookups} is a floor.
          </p>
        )}
        <div className="mt-6">
          <Meter groups={groups} active={active} onActive={onActive} />
          <p className="mt-3 flex flex-wrap gap-x-5 gap-y-1 text-xs text-ink-2">
            <span className="flex items-center gap-1.5">
              <span className={`h-3 w-2 rounded-[2px] bg-current ${toneOf(lookups)}`} /> {lookups - hidden} in {name}'s own record
            </span>
            <span className="flex items-center gap-1.5">
              <span className={`hatch h-3 w-2 rounded-[2px] border border-current ${toneOf(lookups)}`} /> {hidden} inside vendors' records
            </span>
            <span className="flex items-center gap-1.5">
              <span className="h-3 w-0.5 rounded-full bg-fail" /> permerror past 10
            </span>
          </p>
        </div>

        <AddInclude me={name} vendor={add} first={first} taken={new Set(result.senders.rows.map((s) => String(s.sender)))} />

        <div className="mt-8 border-t border-line pt-5">
          <div className="mb-2 flex items-baseline justify-between gap-4">
            <Heading>Every record a receiver may evaluate, in order</Heading>
            <span className="shrink-0 text-xs text-ink-3">lookups on the path</span>
          </div>
          {root.children.length > 0 ? (
            <Tree root={root} ranges={senderRanges(root, result.senders.rows)} tone={toneOf(lookups)} active={active} onActive={onActive} />
          ) : (
            <p className="text-sm text-ink-2">{name} includes no other records.</p>
          )}
        </div>
        <Cypher runs={[result.lookups, result.senders, result.tree]} />
      </section>

      <aside className="min-w-0 divide-y divide-line border-t border-line lg:border-t-0 lg:border-l lg:pl-8">
        <div className="pb-6 lg:pt-1">
          <Heading>What this means</Heading>
          <div className="mt-2 space-y-3 text-[15px] leading-relaxed text-ink-2 [overflow-wrap:anywhere]">
            {explain(name, result.lookups.rows[0] as Lookups, root, result.senders.rows).map((p) => (
              <p key={p}>{p}</p>
            ))}
          </div>
        </div>
        <div className="py-6">
          <Heading>Includes that lead nowhere</Heading>
          {result.dangling.rows.length === 0 ? (
            <p className="mt-2 text-sm text-ink-2">None. Every include ends in a record that exists.</p>
          ) : (
            <ul className="mt-2 space-y-2 text-sm">
              {result.dangling.rows.map((r) => (
                <li key={(r.path as string[]).join('>')} className="font-mono text-[13px] [overflow-wrap:anywhere]">
                  <span className="text-ink-3">{(r.path as string[]).slice(1, -1).map((n) => `${n} → `)}</span>
                  <span className="text-ink">{(r.path as string[]).at(-1)}</span>{' '}
                  <span className="font-sans text-fail">{r.status === 'nxdomain' ? 'does not exist' : 'has no SPF record'}</span>
                  {Boolean(r.redacted) && <span className="font-sans text-ink-3"> (name withheld: anyone could register it)</span>}
                </li>
              ))}
            </ul>
          )}
          <Cypher runs={[result.dangling]} />
        </div>
        {spf && (
          <div className="py-6">
            <Heading>The record as published</Heading>
            <p className="mt-2 font-mono text-[12.5px] leading-relaxed text-ink-2 [overflow-wrap:anywhere]">{spf}</p>
          </div>
        )}
      </aside>
    </div>
  );
}

// Placeholder: the first of these the domain does not include yet, so it never suggests a refused change.
const SUGGEST = ['amazonses.com', 'sendgrid.net', 'mailgun.org', 'spf.protection.outlook.com'];

/** The one step from a result to a preview: what if I add this sender to my record, first or last? */
function AddInclude({ me, vendor, first, taken }: { me: string; vendor: string | null; first: boolean; taken: Set<string> }) {
  const records = useRelate('run', 'top_vendors');
  const [input, setInput] = useState(vendor ?? '');
  const [problem, setProblem] = useState<string | null>(null);
  useEffect(() => {
    setInput(vendor ?? '');
  }, [vendor]);
  const known = new Set(records.data?.rows.map((r) => String(r.name)));
  const at = (isFirst: boolean) => (isFirst ? 'first' : null);

  const submit = (event: React.FormEvent) => {
    event.preventDefault();
    // A record from the snapshot is taken as is (macro names included); anything else must be a domain.
    const typed = input.trim().toLowerCase();
    const parsed = known.has(typed) ? { name: typed } : parseDomain(input);
    if ('error' in parsed) setProblem(parsed.error);
    else if (parsed.name === me) setProblem(`${me} cannot include itself.`);
    else if (taken.has(parsed.name)) setProblem(`${me} already includes ${parsed.name}.`);
    else location.hash = href('check', me, { add: parsed.name, at: at(first) });
  };

  return (
    <section className="mt-8 border-t border-line pt-5" aria-labelledby="add-label">
      <form onSubmit={submit} noValidate>
        <label id="add-label" htmlFor="add" className="text-[15px] font-medium text-ink">
          Preview adding a sender to {me}
        </label>
        <div className="mt-2 flex w-full max-w-xl gap-2">
          <div className="flex h-10 min-w-0 flex-1 items-center rounded-md border border-line bg-surface font-mono text-base sm:text-sm focus-within:border-ink-3 focus-within:outline-2 focus-within:outline-offset-2 focus-within:outline-ink">
            <span className="pl-3 text-ink-3" aria-hidden>
              include:
            </span>
            <input
              id="add"
              list="records"
              value={input}
              onChange={(e) => (setInput(e.target.value), setProblem(null))}
              spellCheck={false}
              autoCapitalize="none"
              autoComplete="off"
              maxLength={300}
              placeholder={SUGGEST.find((n) => n !== me && !taken.has(n)) ?? 'example.com'}
              aria-invalid={problem ? true : undefined}
              aria-describedby={problem ? 'add-problem' : undefined}
              className="h-full min-w-0 flex-1 bg-transparent pr-3 pl-0.5 placeholder:text-ink-3 focus-visible:outline-none"
            />
          </div>
          <button className="h-10 shrink-0 rounded-md border border-line bg-sunk px-4 text-sm font-medium hover:border-ink-3">Preview</button>
          {vendor && (
            <a href={href('check', me)} className="flex h-10 shrink-0 items-center px-2 text-sm text-ink-3 hover:text-ink">
              Clear
            </a>
          )}
        </div>
        <fieldset className="mt-2.5 flex items-center gap-x-4 text-sm text-ink-2">
          <legend className="float-left mr-4 text-ink-3">Put it</legend>
          {[true, false].map((isFirst) => (
            <label key={String(isFirst)} className="flex cursor-pointer items-center gap-1.5">
              <input
                type="radio"
                name="at"
                checked={first === isFirst}
                // With a preview open, moving the include re-runs it; otherwise the choice waits for Preview.
                onChange={() => location.replace(href('check', me, { add: vendor, at: at(isFirst) }))}
                className="accent-ink"
              />
              {isFirst ? 'first' : 'last'}
            </label>
          ))}
        </fieldset>
        <datalist id="records">
          {records.data?.rows.flatMap((r) => (taken.has(String(r.name)) || r.name === me ? [] : [<option key={String(r.name)} value={String(r.name)} />]))}
        </datalist>
      </form>
      {problem && (
        <p id="add-problem" role="alert" className="mt-2 text-sm text-fail">
          {problem}
        </p>
      )}
      {vendor && (
        <div className="mt-5">
          <AddPreview me={me} vendor={vendor} first={first} />
        </div>
      )}
    </section>
  );
}

function statusLine(name: string, status: string, several: boolean) {
  if (status === 'nxdomain') return `${name} does not exist in DNS.`;
  if (status === 'no_spf') return `${name} publishes no SPF record, so receivers cannot tell which servers may send its mail.`;
  if (status === 'macro') return `${name} is an SPF macro, filled in from each message. There is no record to read until a message arrives.`;
  if (several) return `${name} publishes more than one SPF record. Receivers return permerror for every check.`;
  return `DNS gave no usable answer for ${name}: it timed out, failed, or the name publishes more than one SPF record.`;
}

function explain(name: string, { lookups, verdict, dangling, opaque }: Lookups, root: TreeNode, senders: Row[]) {
  const includes = root.children.length;
  const vendors = root.children.filter((c) => c.cost > 1);
  const out = [
    `A receiver reads the record left to right, follows each include, and stops at the first sender that matches. It may spend 10 DNS lookups on that; past 10 the check returns permerror.`,
    `${name} lists ${plural(includes, 'include')}. Read to the end, the record needs ${opaque > 0 ? 'at least ' : ''}${plural(lookups, 'lookup')}` +
      (vendors.length > 0
        ? `, ${lookups - includes - root.own} of them inside vendors' records: ${vendors.map((v) => `${v.name} adds ${v.cost - 1}`).join(', ')}.`
        : '.'),
  ];
  const over = senders.find((s) => (s.max_lookups as number) > 10);
  if (over) out.push(`Mail matched through ${over.sender}${over === senders.at(-1) ? '' : ' or a sender after it'} needs up to ${over.max_lookups} of 10 allowed lookups on its path, so its check can return permerror. Senders listed before it stay within 10.`);
  else if (lookups > 10) out.push(`Every include stays within 10, but mail that matches none of them needs ${lookups} of 10 allowed lookups and returns permerror.`);
  else if (dangling > 0) out.push(`The count stays within 10, but a check stops with permerror at the first name that does not exist or has no SPF record. Mail matched by a sender listed before it is not affected.`);
  else if (verdict === 'EDGE') out.push(`${lookups === 10 ? 'One more lookup' : 'Two more lookups'} in any vendor's record and mail from the last sender needs 11 of 10 allowed lookups. Vendors change their records without notice.`);
  else out.push(`${opaque > 0 ? 'At most ' : ''}${plural(10 - lookups, 'lookup')} to spare on the longest path.`);
  return out;
}
