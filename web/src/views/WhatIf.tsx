import { useState } from 'react';
import { useRelate } from '../useRelate';
import type { Impact as Change, Result, Row, Site } from '../engine/client';
import type { Scenario } from '../engine/writes';
import { href } from '../route';
import { Budget, LIMIT } from '../ui/Meter';
import { Skyline } from '../ui/Skyline';
import { Proof } from '../ui/Proof';
import { Cypher } from '../ui/Cypher';
import { Heading, Name, fmt, range } from '../ui/bits';
import { AddPreview } from './AddPreview';

const SCENARIOS: Scenario[] = ['plus_one', 'nxdomain', 'add_vendor'];
const SHOWN = 100;

export function WhatIf({ vendor, params, me }: { vendor: string; params: URLSearchParams; me: string }) {
  const asked = params.get('change') as Scenario;
  const change = SCENARIOS.includes(asked) ? asked : 'plus_one';
  const to = params.get('to') || me;
  const tabs: [Scenario, string, string][] = [
    ['plus_one', 'It costs one more lookup', href('what-if', vendor)],
    ['nxdomain', 'It stops existing', href('what-if', vendor, { change: 'nxdomain' })],
    ['add_vendor', `I add it to ${to}`, href('what-if', vendor, { change: 'add_vendor', to })],
  ];

  return (
    <div className="grid gap-10 lg:grid-cols-[250px_minmax(0,1fr)] lg:gap-0">
      <Records vendor={vendor} link={(name) => href('what-if', name, change === 'add_vendor' ? { change, to } : { change })} />

      <section className="order-1 min-w-0 lg:order-2 lg:pl-8">
        <p className="text-sm text-ink-3">What if this record changes</p>
        <h1 className="mt-0.5 font-mono text-2xl font-semibold tracking-tight [overflow-wrap:anywhere] sm:text-[28px]"><Name name={vendor} /></h1>
        <nav aria-label="Change" className="mt-4 inline-flex max-w-full flex-wrap gap-0.5 rounded-md border border-line p-0.5">
          {tabs.map(([id, label, link]) => (
            <a
              key={id}
              href={link}
              aria-current={change === id ? 'true' : undefined}
              className={`min-w-0 rounded-sm px-3 py-1.5 text-sm font-medium [overflow-wrap:anywhere] ${change === id ? 'bg-ink text-page' : 'text-ink-2 hover:bg-sunk hover:text-ink'}`}
            >
              {label}
            </a>
          ))}
        </nav>

        <div className="mt-7">
          {change === 'add_vendor' ? <AddPreview me={to} vendor={vendor} /> : <Impact scenario={change} vendor={vendor} site={params.get('site')} />}
        </div>
      </section>
    </div>
  );
}

/** The top records by radius, or every record in the graph whose name contains the filter. */
function Records({ vendor, link }: { vendor: string; link: (name: string) => string }) {
  const top = useRelate('run', 'top_vendors');
  const names = useRelate('names');
  const [filter, setFilter] = useState('');
  const seeds = new Map(top.data?.rows.map((r) => [String(r.name), Number(r.seeds)]));
  const text = filter.trim().toLowerCase();
  // names arrive sorted by name; a stable sort by radius keeps that order among records outside the top.
  const matches = text ? (names.data ?? []).filter((n) => n.includes(text)).sort((a, b) => (seeds.get(b) ?? 0) - (seeds.get(a) ?? 0)) : null;

  return (
    <nav aria-labelledby="records-heading" className="order-2 min-w-0 lg:sticky lg:top-[4.5rem] lg:order-1 lg:max-h-[calc(100dvh-6rem)] lg:self-start lg:overflow-y-auto lg:border-r lg:border-line lg:pr-3">
      <Heading>
        <span id="records-heading">Records the top sites depend on</span>
      </Heading>
      <label htmlFor="record-filter" className="sr-only">
        Filter records by name
      </label>
      <input
        id="record-filter"
        type="search"
        value={filter}
        onChange={(e) => setFilter(e.target.value)}
        spellCheck={false}
        autoCapitalize="none"
        autoComplete="off"
        maxLength={100}
        placeholder={names.data ? `Filter ${fmt(names.data.length)} records` : 'Filter records'}
        className="mt-2 h-9 w-full rounded-md border border-line bg-surface px-3 font-mono text-base placeholder:font-sans placeholder:text-ink-3 sm:text-[13px] focus:border-ink-3 focus-visible:outline-none"
      />
      {matches && (
        <p className="mt-2 text-xs text-ink-3" aria-live="polite">
          {matches.length === 0
            ? `No record name contains “${text.slice(0, 40)}”.`
            : matches.length > SHOWN
              ? `${fmt(matches.length)} records, the first ${SHOWN} shown`
              : `${fmt(matches.length)} record${matches.length === 1 ? '' : 's'}`}
        </p>
      )}
      <ul className="mt-2 -mx-2 max-h-[420px] overflow-y-auto lg:max-h-none">
        {(matches?.slice(0, SHOWN) ?? [...seeds.keys()]).map((name) => (
          <li key={name}>
            <a
              href={link(name)}
              aria-current={name === vendor ? 'page' : undefined}
              className={`flex items-center gap-3 rounded-sm px-2 py-1.5 text-[13px] ${name === vendor ? 'bg-sunk text-ink' : 'text-ink-2 hover:bg-sunk/60 hover:text-ink'}`}
            >
              <span className="min-w-0 flex-1 truncate font-mono">{name}</span>
              <span className="shrink-0 text-xs tabular-nums text-ink-3">{seeds.has(name) ? fmt(seeds.get(name)) : ''}</span>
            </a>
          </li>
        ))}
      </ul>
      {top.data && <Cypher runs={[top.data]} />}
    </nav>
  );
}

type Data = Result<'impact'>;

function Impact({ scenario, vendor, site }: { scenario: Change; vendor: string; site: string | null }) {
  const impact = useRelate('impact', scenario, vendor);
  if (impact.error) {
    return (
      <p role="alert" className="text-fail">
        The transaction failed: {impact.error}
      </p>
    );
  }
  // The previous record's result stays in state while the next one runs: never show it under the new name.
  const data = impact.data?.vendor === vendor && impact.data.scenario === scenario ? impact.data : undefined;
  if (!data) return <p className="text-ink-3">Running the change inside a transaction…</p>;

  const hit = data.sites.filter((s) => (data.scenario === 'plus_one' ? s.crossed : s.permerror));
  const current = data.sites.find((s) => s.seed === site) ?? hit[0] ?? null;
  const select = (seed: string) => location.replace(href('what-if', vendor, { change: scenario === 'plus_one' ? null : scenario, site: seed }));

  return (
    <div className={`transition-opacity ${impact.loading ? 'opacity-60' : ''}`}>
      {data.sites.length === 0 ? (
        <p className="text-lg text-ink-2">No site in the snapshot reaches {data.vendor}, so this change moves nothing.</p>
      ) : (
        <>
          <p className="max-w-3xl text-sm text-ink-2">
            {fmt(data.sites.length)} {data.sites.length === 1 ? 'site evaluates' : 'sites evaluate'} {data.vendor}.
            {data.hidden.rows.length > 0 && ` ${fmt(data.hidden.rows.length)} of them do not name it: it arrives inside another record they include.`}
          </p>
          {data.scenario === 'plus_one' ? <PlusOne data={data} hit={hit} /> : <Gone data={data} hit={hit} />}
          <div className="mt-7">
            <Skyline key={`${data.scenario} ${data.vendor}`} sites={data.sites} selected={current?.seed ?? null} onSelect={select} />
          </div>
          <div className="mt-8 grid gap-8 xl:grid-cols-2">
            <SiteList sites={hit} scenario={data.scenario} selected={current?.seed ?? null} onSelect={select} />
            {current && <Detail scenario={data.scenario} vendor={data.vendor} site={current} />}
          </div>
        </>
      )}
      <Proof
        proof={data.proof}
        reads={
          data.scenario === 'plus_one'
            ? [
                ['radius', `${fmt(data.after.rows.length)} sites, lookups inside the change`],
                ...(data.senders.length > 0 ? [['senders', `once per site past 10, ${data.senders.length}×`] as [string, string]] : []),
              ]
            : [['dangling_from_seeds', `${fmt(hit.length)} sites now reach a missing name`]]
        }
      />
      <Cypher
        runs={[data.before, data.after, ...data.senders.slice(0, 1), ...data.paths.slice(0, 1), data.hidden, ...(data.agrees ? [data.agrees] : [])]}
        note={
          (data.scenario === 'plus_one' ? 'radius.cypher ran before the change and inside the transaction.' : 'radius.cypher ran before the change, dangling_from_seeds.cypher inside the transaction.') +
          (data.senders.length > 1 ? ` senders.cypher ran inside it once per site past 10, and paths.cypher after it, ${data.senders.length} times each; the first runs are shown.` : '')
        }
      />
    </div>
  );
}

function PlusOne({ data, hit }: { data: Data; hit: Site[] }) {
  const already = data.before.rows.filter((r) => (r.lookups as number) > LIMIT).length;
  const after = data.after.rows.filter((r) => (r.lookups as number) > LIMIT).length;
  const later = hit.filter((s) => s.later).length;
  return (
    <>
      {hit.length > 0 ? (
        <p className="mt-4 flex flex-wrap items-center gap-x-4 gap-y-1">
          <span className="text-[64px] leading-none font-semibold tracking-tighter text-fail tabular-nums sm:text-[80px]">{fmt(hit.length)}</span>
          <span className="max-w-2xl">
            <span className="block text-lg text-ink-2">more sites would need more than 10 allowed lookups, read to the end</span>
            <span className="mt-1 block text-sm text-ink-3 tabular-nums">
              {fmt(already)} already past 10 → <span className="text-fail">{fmt(after)}</span> after the change
            </span>
          </span>
        </p>
      ) : (
        <p className="mt-4">
          <span className="block text-3xl font-semibold tracking-tight text-ok">No additional site crosses 10</span>
          <span className="mt-1 block text-sm text-ink-3">
            {already > 0 ? `${fmt(already)} of the ${fmt(data.sites.length)} are already past it.` : `None of the ${fmt(data.sites.length)} is past it now.`}
          </span>
        </p>
      )}
      {later > 0 && (
        <p className="mt-3 max-w-3xl text-[15px] text-ink">
          For {fmt(later)} of them the sender that goes past 10 is not <span className="font-mono text-[14px]">{data.vendor}</span>: it is listed after it.
        </p>
      )}
      {data.agrees && <Agrees agrees={data.agrees.rows} sites={hit} />}
    </>
  );
}

function Gone({ data, hit }: { data: Data; hit: Site[] }) {
  const within = hit.filter((s) => s.before <= LIMIT).length;
  return (
    <p className="mt-4 flex flex-wrap items-center gap-x-4 gap-y-1">
      <span className={`text-[64px] leading-none font-semibold tracking-tighter tabular-nums sm:text-[80px] ${hit.length > 0 ? 'text-fail' : 'text-ok'}`}>{fmt(hit.length)}</span>
      <span className="max-w-2xl">
        <span className="block text-lg text-ink-2">sites would return permerror on the path that reaches {data.vendor}, whatever their lookup count</span>
        <span className="mt-1 block text-sm text-ink-3">
          A check stops at an include that does not exist. {fmt(within)} of them are within 10 lookups today.
        </span>
      </span>
    </p>
  );
}

function Agrees({ agrees, sites }: { agrees: Row[]; sites: Site[] }) {
  const same = agrees.length === sites.length && agrees.every((r) => sites.some((s) => s.seed === r.seed));
  return (
    <p className={`mt-3 text-sm ${same ? 'text-ink-3' : 'text-fail'}`}>
      <span className="font-mono text-xs">breaks_if_plus_one.cypher</span>, a read-only query over the same graph, finds {same ? 'the same' : 'different'} {fmt(agrees.length)} sites.
    </p>
  );
}

function SiteList({ sites, scenario, selected, onSelect }: { sites: Site[]; scenario: Change; selected: string | null; onSelect: (seed: string) => void }) {
  if (sites.length === 0) return <p className="text-ink-2">{scenario === 'plus_one' ? 'Every site that reaches it stays within 10 lookups.' : 'No other site reaches it.'}</p>;
  return (
    <ol className="max-h-[440px] min-w-0 overflow-y-auto border-t border-line" aria-label="Sites">
      {sites.map((s) => (
        <li key={s.seed}>
          <button
            onClick={() => onSelect(s.seed)}
            aria-pressed={s.seed === selected}
            className={`flex w-full items-center gap-3 border-b border-line/60 px-1 py-2 text-left text-sm ${s.seed === selected ? 'bg-sunk' : 'hover:bg-sunk/50'}`}
          >
            <span className="w-12 shrink-0 font-mono text-xs tabular-nums text-ink-3">#{fmt(s.rank)}</span>
            <span className="min-w-0 flex-1">
              <span className="block truncate font-mono text-[13px] text-ink">{s.seed}</span>
              <span className="flex text-xs text-ink-3">
                <span className="truncate">
                  {scenario === 'nxdomain'
                    ? s.via
                      ? `arrives inside ${s.via.join(', ')}`
                      : 'names it'
                    : s.sender
                      ? `mail through ${s.sender}`
                      : 'mail that matches no include'}
                </span>
                {s.later && <span className="shrink-0 whitespace-pre text-ink-2"> · listed after</span>}
              </span>
            </span>
            {scenario === 'nxdomain' ? (
              <span className="shrink-0 text-right text-xs text-fail">permerror</span>
            ) : (
              <>
                <span className={`w-14 shrink-0 text-right text-xs tabular-nums ${s.after > LIMIT ? 'text-fail' : 'text-ink-2'}`}>{s.needs} of 10</span>
                <span className="hidden sm:block">
                  <Budget lookups={s.after} added={Math.max(0, s.after - s.before)} />
                </span>
              </>
            )}
          </button>
        </li>
      ))}
    </ol>
  );
}

/** One site under the change: the chains that reach the record, and its sender paths before and inside it. */
function Detail({ scenario, vendor, site }: { scenario: Change; vendor: string; site: Site }) {
  const detail = useRelate('detail', scenario, vendor, site.seed);
  const d = detail.data?.paths.params.seed === site.seed ? detail.data : undefined;
  const paths = (d?.paths.rows ?? []).map((r) => r.path as string[]);
  const reaching = new Set(paths.map((p) => p[1]));
  const gone = scenario === 'nxdomain';
  const was = new Map(d?.before.senders.rows.map((s) => [s.pos, range(s)]));
  const after = d ? Number(d.after.lookups.rows[0]?.lookups) : site.after;
  // A missing include ends the check, so a sender listed after the first one that reaches it is never evaluated.
  const senders = (gone ? d?.before : d?.after)?.senders.rows ?? [];
  const firstReach = senders.findIndex((s) => reaching.has(String(s.sender)));

  return (
    <section aria-live="polite" aria-label={`${site.seed} under this change`} className="min-w-0 rounded-md border border-line bg-surface p-4 sm:p-5">
      <div className="flex flex-wrap items-baseline gap-x-3 gap-y-1">
        <h2 className="min-w-0 font-mono text-lg font-semibold [overflow-wrap:anywhere]"><Name name={site.seed} /></h2>
        <span className="font-mono text-xs text-ink-3">#{fmt(site.rank)}</span>
        <a href={href('check', site.seed)} className="ml-auto text-sm text-ink-2 underline decoration-line underline-offset-4 hover:text-ink">
          Open in Check
        </a>
      </div>
      <dl className="mt-3 grid grid-cols-[auto_auto_minmax(0,1fr)] items-center gap-x-3 gap-y-1.5 text-sm">
        <dt className="text-ink-3">now</dt>
        <dd className="text-right tabular-nums">{site.before}</dd>
        <dd>
          <Budget lookups={site.before} />
        </dd>
        <dt className="text-ink-3">inside</dt>
        {gone ? (
          <dd className="col-span-2 text-fail">{site.permerror ? `permerror on the path through ${vendor}` : 'its own record is the one that stops existing'}</dd>
        ) : (
          <>
            <dd className={`text-right tabular-nums ${after > LIMIT ? 'text-fail' : ''}`}>{after}</dd>
            <dd>
              <Budget lookups={after} added={Math.max(0, after - site.before)} />
            </dd>
          </>
        )}
      </dl>
      {!gone && site.later && site.sender && (
        <p className="mt-4 text-sm leading-relaxed text-ink-2">
          <span className="font-mono text-[13px] text-ink">{site.sender}</span> goes past 10 without reaching <span className="font-mono text-[13px]">{vendor}</span>. It is listed after it, so the extra lookup is spent before{' '}
          <span className="font-mono text-[13px]">{site.sender}</span> is evaluated.
        </p>
      )}

      {detail.error && <p className="mt-4 text-sm text-fail">{detail.error}</p>}
      {d && (
        <div className={detail.loading ? 'opacity-60' : ''}>
          {paths.length > 0 && (
            <div className="mt-5">
              <Heading>
                {paths.length === 1 ? 'The path' : `${paths.length} paths`} from {site.seed} to {vendor}
              </Heading>
              {site.via && (
                <p className="mt-1 text-sm text-ink-2">
                  {site.seed} does not name {vendor}: it arrives inside <span className="font-mono text-[13px] text-ink">{site.via.join(', ')}</span>.
                </p>
              )}
              <div className="mt-2 space-y-2">
                {paths.slice(0, 6).map((p) => (
                  <Chain key={p.join('>')} path={p} scenario={scenario} />
                ))}
                {paths.length > 6 && <p className="text-xs text-ink-3">and {paths.length - 6} more</p>}
              </div>
            </div>
          )}
          <div className="mt-5">
            <Heading>Sender paths, inside the change</Heading>
            <ul className="mt-2 space-y-1.5 text-sm leading-relaxed text-ink-2">
              {senders.map((s, i) => {
                const name = <span className="font-mono text-[13px] text-ink">{String(s.sender)}</span>;
                const max = s.max_lookups as number;
                if (gone && firstReach >= 0 && i >= firstReach) {
                  return (
                    <li key={String(s.pos)} className="[overflow-wrap:anywhere]">
                      Mail through {name}{' '}
                      {s.sender === vendor ? (
                        <>
                          finds no record there: the check <span className="text-fail">returns permerror</span>.
                        </>
                      ) : reaching.has(String(s.sender)) ? (
                        <>
                          reaches <span className="font-mono text-[13px]">{vendor}</span>: a check that gets there <span className="text-fail">returns permerror</span>.
                        </>
                      ) : (
                        <>
                          is listed after <span className="font-mono text-[13px]">{String(senders[firstReach]!.sender)}</span>: the check stops at <span className="font-mono text-[13px]">{vendor}</span> first and <span className="text-fail">returns permerror</span>.
                        </>
                      )}
                    </li>
                  );
                }
                const before = was.get(s.pos);
                const changed = !gone && before !== range(s);
                return (
                  <li key={String(s.pos)} className={`[overflow-wrap:anywhere] ${changed || reaching.has(String(s.sender)) ? '' : 'opacity-50'}`}>
                    Mail through {name} needs <span className={max > LIMIT ? 'text-fail' : max >= 9 ? 'text-edge' : 'text-ink'}>{range(s)}</span> of 10 allowed lookups on this path
                    {changed && before && <span className="text-ink-3"> (now {before})</span>}.
                  </li>
                );
              })}
              {gone && site.permerror ? (
                <li>
                  Mail that matches no include <span className="text-fail">returns permerror</span>.
                </li>
              ) : (
                !gone &&
                after > LIMIT &&
                !senders.some((s) => (s.max_lookups as number) > LIMIT) && (
                  <li>
                    Mail that matches no include needs <span className="text-fail">{after}</span> of 10 allowed lookups.
                  </li>
                )
              )}
            </ul>
          </div>
          <Cypher runs={[d.paths, gone ? d.before.senders : d.after.senders]} note={gone ? 'senders.cypher ran before the change.' : 'senders.cypher ran before the change and inside a transaction that was rolled back.'} />
        </div>
      )}
    </section>
  );
}

function Chain({ path, scenario }: { path: string[]; scenario: Change }) {
  return (
    <ol className="flex flex-wrap items-center gap-x-1.5 gap-y-1 font-mono text-xs">
      {path.map((name, i) => {
        const changed = i === path.length - 1;
        return (
          <li key={i} className="flex min-w-0 items-center gap-1.5">
            {i > 0 && (
              <span className="text-ink-3" aria-hidden>
                →
              </span>
            )}
            <span className={`min-w-0 rounded-sm border px-1.5 py-0.5 [overflow-wrap:anywhere] ${changed ? 'border-fail text-fail' : i === 0 ? 'border-line text-ink' : 'border-line text-ink-2'}`}>
              {name}
              {changed && <span className="ml-1.5 font-sans text-[11px]">{scenario === 'plus_one' ? '+1 lookup' : 'does not exist'}</span>}
            </span>
          </li>
        );
      })}
    </ol>
  );
}
