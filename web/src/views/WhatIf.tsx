import { useRef, useState } from 'react';
import { useRelate } from '../useRelate';
import type { Impact as Change, Result, Row, Site } from '../engine/client';
import type { Scenario } from '../engine/writes';
import { href } from '../route';
import { Budget, inkOf, LIMIT } from '../ui/Meter';
import { Skyline } from '../ui/Skyline';
import { Proof } from '../ui/Proof';
import { Cypher } from '../ui/Cypher';
import { Heading, Name, fmt, range } from '../ui/bits';
import { Counting } from '../ui/Counting';
import { AddPreview } from './AddPreview';

const SCENARIOS: Scenario[] = ['plus_one', 'nxdomain', 'add_vendor'];
const SHOWN = 100;

export function WhatIf({ vendor, params, me }: { vendor: string; params: URLSearchParams; me: string }) {
  const asked = params.get('change') as Scenario;
  const change = SCENARIOS.includes(asked) ? asked : 'plus_one';
  const to = params.get('to') || me;
  const tabs: [Scenario, string, string][] = [
    ['plus_one', 'One more lookup', href('what-if', vendor)],
    ['nxdomain', 'Stops existing', href('what-if', vendor, { change: 'nxdomain' })],
    ['add_vendor', `Added to ${to}`, href('what-if', vendor, { change: 'add_vendor', to })],
  ];

  return (
    // The page's bottom padding moves into the right column, so the records column can reach the bottom of the
    // window and still has room to stay put at the end of the page.
    <div className="grid gap-6 lg:-mb-16 lg:grid-cols-[256px_minmax(0,1fr)] lg:gap-14">
      <Records vendor={vendor} link={(name) => href('what-if', name, change === 'add_vendor' ? { change, to } : { change })} />

      <section className="min-w-0 lg:pb-16">
        <p className="text-[15px] text-ink-3">What if this record changes</p>
        <h1 className="mt-1 text-[28px] leading-tight font-semibold tracking-tight text-balance [overflow-wrap:anywhere] sm:text-4xl"><Name name={vendor} /></h1>
        <nav aria-label="Change" className="mt-5 grid grid-cols-3 gap-1 rounded-lg bg-sunk p-1 sm:inline-flex">
          {tabs.map(([id, label, link]) => (
            <a
              key={id}
              href={link}
              aria-current={change === id ? 'true' : undefined}
              className={`tap flex min-w-0 items-center justify-center rounded-[7px] px-2 py-2 text-center text-[14px] leading-tight font-medium [overflow-wrap:anywhere] sm:px-3.5 sm:text-[15px] ${change === id ? 'bg-page text-ink shadow-[0_1px_3px_oklch(0.2_0.015_260/0.12)]' : 'text-ink-2 hover:text-ink'}`}
            >
              {label}
            </a>
          ))}
        </nav>

        <div className="mt-10">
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
  // On a phone the list folds away above the page; on a wide screen it is always open beside it.
  const [open, setOpen] = useState(false);
  const seeds = new Map(top.data?.rows.map((r) => [String(r.name), Number(r.seeds)]));
  const text = filter.trim().toLowerCase();
  // names arrive sorted by name; a stable sort by radius keeps that order among records outside the top.
  const matches = text ? (names.data ?? []).filter((n) => n.includes(text)).sort((a, b) => (seeds.get(b) ?? 0) - (seeds.get(a) ?? 0)) : null;

  return (
    <nav aria-labelledby="records-heading" className="quiet-scroll fade-edges min-w-0 lg:sticky lg:top-20 lg:-ml-2 lg:max-h-[calc(100dvh-5rem)] lg:self-start lg:overflow-y-auto lg:px-2 lg:pb-6">
      <button
        type="button"
        onClick={() => setOpen(!open)}
        aria-expanded={open}
        aria-controls="records"
        className="flex h-11 w-full items-center justify-between rounded-lg bg-sunk px-3.5 text-[15px] font-medium text-ink transition-colors active:bg-line lg:hidden"
      >
        Choose another record
        <svg viewBox="0 0 16 16" aria-hidden className={`size-4 text-ink-3 transition-transform duration-300 ease-[cubic-bezier(0.2,0.8,0.2,1)] ${open ? 'rotate-180' : ''}`}>
          <path d="M4 6l4 4 4-4" fill="none" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round" />
        </svg>
      </button>
      <div
        id="records"
        className={`grid grid-cols-1 transition-[grid-template-rows,visibility] duration-300 ease-[cubic-bezier(0.2,0.8,0.2,1)] motion-reduce:transition-none lg:visible lg:grid-rows-[1fr] ${open ? 'grid-rows-[1fr]' : 'invisible grid-rows-[0fr]'}`}
      >
        <div className="min-h-0 overflow-hidden max-lg:-mx-2 max-lg:px-2 max-lg:pt-3 lg:overflow-visible">
          <div className="max-lg:sr-only">
            <Heading>
              <span id="records-heading">Records the top sites depend on</span>
            </Heading>
          </div>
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
            className="mt-3 h-10 w-full rounded-md border border-line pointer-coarse:h-11 bg-page px-3 text-base placeholder:text-ink-3 sm:text-[15px] focus:border-accent focus:ring-3 focus:ring-accent/15 focus-visible:outline-none"
          />
          {matches && (
            <p className="mt-2 text-[13px] text-ink-3" aria-live="polite">
              {matches.length === 0
                ? `No record name contains “${text.slice(0, 40)}”.`
                : matches.length > SHOWN
                  ? `${fmt(matches.length)} records, the first ${SHOWN} shown`
                  : `${fmt(matches.length)} record${matches.length === 1 ? '' : 's'}`}
            </p>
          )}
          <ul className="quiet-scroll fade-edges mt-3 -mx-2 max-h-[360px] overflow-y-auto lg:max-h-none lg:overflow-visible">
            {(matches?.slice(0, SHOWN) ?? byRadius([...seeds.keys()])).map((name) => (
              <li key={name}>
                <a
                  href={link(name)}
                  onClick={() => setOpen(false)}
                  aria-current={name === vendor ? 'page' : undefined}
                  className={`flex items-center gap-3 rounded-[7px] px-2.5 py-2.5 text-[15px] lg:py-2 ${name === vendor ? 'bg-sunk font-medium text-ink' : 'text-ink-2 hover:bg-sunk/60 hover:text-ink active:bg-sunk'}`}
                >
                  <span className={`min-w-0 flex-1 truncate ${isMacro(name) ? 'font-mono text-[13px] text-ink-3' : ''}`} title={isMacro(name) ? `${name} (SPF macro, filled in per message)` : name}>
                    {name}
                  </span>
                  <span className="shrink-0 text-[13px] tabular-nums text-ink-3">{seeds.has(name) ? fmt(seeds.get(name)) : ''}</span>
                </a>
              </li>
            ))}
          </ul>
          {top.data && <Cypher runs={[top.data]} />}
        </div>
      </div>
    </nav>
  );
}

// SPF macros (%{i}, %{d}…) are records too, but read as noise among names: they go last, dimmed.
const isMacro = (name: string) => name.includes('%{');
const byRadius = (names: string[]) => [...names.filter((n) => !isMacro(n)), ...names.filter(isMacro)];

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
  const data = impact.data;
  if (!data) return <Counting>Running the change inside a transaction…</Counting>;
  // The previous record's result stays, faded and inert, while the next one runs: the page keeps its shape.
  const stale = data.vendor !== vendor || data.scenario !== scenario;

  const hit = data.sites.filter((s) => (data.scenario === 'plus_one' ? s.crossed : s.permerror));
  const current = data.sites.find((s) => s.seed === site) ?? hit[0] ?? null;
  const select = (seed: string) => location.replace(href('what-if', vendor, { change: scenario === 'plus_one' ? null : scenario, site: seed }));

  return (
    <div aria-busy={stale} inert={stale} className={`transition-opacity ${stale ? 'opacity-40' : ''}`}>
      {data.sites.length === 0 ? (
        <p className="text-lg text-ink-2">No site in the snapshot reaches {data.vendor}, so this change moves nothing.</p>
      ) : (
        <>
          {/* As tall as the tallest headline (number and note), so the chart stays put across records and changes. */}
          <div className="lg:min-h-[176px]">{data.scenario === 'plus_one' ? <PlusOne data={data} hit={hit} /> : <Gone data={data} hit={hit} />}</div>
          <div className="mt-12">
            <div className="flex flex-wrap items-baseline justify-between gap-x-6 gap-y-2">
              <Heading>
                {fmt(data.sites.length)} {data.sites.length === 1 ? 'site evaluates' : 'sites evaluate'} {data.vendor}
              </Heading>
              <p className="flex gap-5 text-[13px] text-ink-2">
                <span className="flex items-center gap-1.5">
                  <span className="size-2.5 rounded-full bg-fail" /> {data.scenario === 'plus_one' ? 'crosses 10' : 'returns permerror'}
                </span>
                <span className="flex items-center gap-1.5">
                  <span className="size-2.5 rounded-full bg-spent" /> lookups each needs
                </span>
              </p>
            </div>
            <Skyline key={`${data.scenario} ${data.vendor}`} sites={data.sites} selected={current?.seed ?? null} onSelect={select} onPick={reveal} />
          </div>
          <div className="mt-6 max-w-3xl space-y-1 text-[15px] leading-relaxed text-ink-2 lg:min-h-[49px]">
            {data.hidden.rows.length > 0 && (
              <p>
                {fmt(data.hidden.rows.length)} of them do not name {data.vendor}: it arrives inside another record they include.
              </p>
            )}
            {data.scenario === 'plus_one' && data.agrees && <Agrees agrees={data.agrees.rows} sites={hit} />}
          </div>
          {/* Room for the tallest site card (about 715 px), so picking another site does not change the page height. */}
          <div className="mt-12 grid items-start gap-8 xl:min-h-[760px] xl:grid-cols-2">
            <SiteList sites={hit} scenario={data.scenario} selected={current?.seed ?? null} onSelect={select} />
            {current && <Detail key={`${data.scenario} ${data.vendor}`} scenario={data.scenario} vendor={data.vendor} site={current} />}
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
        <p className="mt-7 flex flex-wrap items-center gap-x-5 gap-y-1">
          <span className="text-[64px] leading-[0.9] font-semibold tracking-tighter text-fail tabular-nums sm:text-[88px]">{fmt(hit.length)}</span>
          <span className="max-w-xl">
            <span className="block text-xl leading-snug text-ink">more sites would need more than 10 allowed lookups</span>
            <span className="mt-1.5 block text-[15px] text-ink-2 tabular-nums">
              {fmt(after)} past 10 in total, up from {fmt(already)}
            </span>
          </span>
        </p>
      ) : (
        <p className="mt-6">
          <span className="block text-3xl font-semibold tracking-tight text-ok">No additional site crosses 10</span>
          <span className="mt-1.5 block text-[15px] text-ink-2">
            {already > 0 ? `${fmt(already)} of the ${fmt(data.sites.length)} are already past it.` : `None of the ${fmt(data.sites.length)} is past it now.`}
          </span>
        </p>
      )}
      {later > 0 && (
        <p className="mt-6 max-w-2xl rounded-xl bg-surface px-4 py-3 text-[15px] leading-relaxed text-ink">
          <span className="font-semibold">For {fmt(later)} of the {fmt(hit.length)}</span>, the sender that goes past 10 is not {data.vendor}. It is listed after it.
        </p>
      )}
    </>
  );
}

function Gone({ data, hit }: { data: Data; hit: Site[] }) {
  const within = hit.filter((s) => s.before <= LIMIT).length;
  return (
    <p className="mt-6 flex flex-wrap items-center gap-x-5 gap-y-1">
      <span className={`text-[64px] leading-[0.9] font-semibold tracking-tighter tabular-nums sm:text-[88px] ${hit.length > 0 ? 'text-fail' : 'text-ok'}`}>{fmt(hit.length)}</span>
      <span className="max-w-xl">
        <span className="block text-xl leading-snug text-ink">sites would return permerror on the path that reaches {data.vendor}</span>
        <span className="mt-1.5 block text-[15px] text-ink-2">
          A check stops at an include that does not exist. {fmt(within)} of them are within 10 lookups today.
        </span>
      </span>
    </p>
  );
}

function Agrees({ agrees, sites }: { agrees: Row[]; sites: Site[] }) {
  const same = agrees.length === sites.length && agrees.every((r) => sites.some((s) => s.seed === r.seed));
  return (
    <p className={`text-[13px] ${same ? 'text-ink-3' : 'text-fail'}`}>
      Cross-checked: <span className="font-mono">breaks_if_plus_one.cypher</span>, a read-only query over the same graph, finds {same ? 'the same' : 'different'} {fmt(agrees.length)} sites.
    </p>
  );
}

// Below the two-column width the site card sits under the list: a tap scrolls to it, or nothing would seem to happen.
function reveal() {
  if (matchMedia('(min-width: 80rem)').matches) return;
  const smooth = !matchMedia('(prefers-reduced-motion: reduce)').matches;
  requestAnimationFrame(() => document.getElementById('site-detail')?.scrollIntoView({ behavior: smooth ? 'smooth' : 'auto', block: 'start' }));
}

function SiteList({ sites, scenario, selected, onSelect }: { sites: Site[]; scenario: Change; selected: string | null; onSelect: (seed: string) => void }) {
  if (sites.length === 0) return <p className="text-base text-ink-2">{scenario === 'plus_one' ? 'Every site that reaches it stays within 10 lookups.' : 'No other site reaches it.'}</p>;
  return (
    // The height stops partway through a row and the edge fades while more is below, so the list reads as one that scrolls.
    <ol className="quiet-scroll fade-edges -mx-2 max-h-[344px] min-w-0 overflow-y-auto sm:max-h-[592px]" aria-label="Sites">
      {sites.map((s) => (
        <li key={s.seed}>
          <button
            onClick={() => (onSelect(s.seed), reveal())}
            aria-pressed={s.seed === selected}
            className={`flex w-full items-center gap-3 rounded-lg px-3 py-2.5 text-left text-[15px] transition-colors ${s.seed === selected ? 'bg-sunk' : 'hover:bg-surface active:bg-sunk'}`}
          >
            <span className="w-12 shrink-0 text-[13px] tabular-nums text-ink-3 max-sm:hidden">#{fmt(s.rank)}</span>
            <span className="min-w-0 flex-1">
              <span className="block truncate font-medium text-ink">{s.seed}</span>
              <span className="flex text-[13px] text-ink-3">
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
              <span className="shrink-0 text-right text-[13px] font-medium text-fail">permerror</span>
            ) : (
              <>
                <span className={`shrink-0 text-right text-[15px] font-semibold tabular-nums ${s.after > LIMIT ? 'text-fail' : 'text-ink-2'}`}>{s.needs}<span className="font-normal text-ink-3"> of 10</span></span>
              </>
            )}
          </button>
        </li>
      ))}
    </ol>
  );
}

/** One site under the change: the chains that reach the record, and its sender paths before and inside it. */
function Detail({ scenario, vendor, site: picked }: { scenario: Change; vendor: string; site: Site }) {
  const detail = useRelate('detail', scenario, vendor, picked.seed);
  // The card shows one site at a time: the last one whose paths have arrived. Until the picked site's
  // answer lands, the whole card (name and numbers too) stays on the previous site, dimmed if the wait is slow.
  const ready = detail.data?.paths.params.seed === picked.seed;
  const last = useRef(picked);
  if (ready) last.current = picked;
  const site = ready || !detail.data ? picked : last.current;
  const d = detail.data;
  const paths = (d?.paths.rows ?? []).map((r) => r.path as string[]);
  const reaching = new Set(paths.map((p) => p[1]));
  const gone = scenario === 'nxdomain';
  const was = new Map(d?.before.senders.rows.map((s) => [s.pos, range(s)]));
  const after = d ? Number(d.after.lookups.rows[0]?.lookups) : site.after;
  // A missing include ends the check, so a sender listed after the first one that reaches it is never evaluated.
  const senders = (gone ? d?.before : d?.after)?.senders.rows ?? [];
  const firstReach = senders.findIndex((s) => reaching.has(String(s.sender)));

  return (
    <section id="site-detail" aria-live="polite" aria-label={`${site.seed} under this change`} className={`min-w-0 scroll-mt-20 rounded-2xl bg-surface p-5 transition-opacity sm:p-6 xl:sticky xl:top-24 ${detail.loading ? 'opacity-60' : ''}`}>
      <div className="flex flex-wrap items-baseline gap-x-3 gap-y-1">
        <h2 className="min-w-0 text-xl font-semibold tracking-tight [overflow-wrap:anywhere]"><Name name={site.seed} /></h2>
        <span className="text-[13px] text-ink-3">#{fmt(site.rank)}</span>
        <a href={href('check', site.seed)} className="tap -my-2.5 ml-auto py-2.5 text-[15px] font-medium text-accent hover:underline hover:underline-offset-4">
          Open in Check
        </a>
      </div>
      <dl className="mt-4 grid grid-cols-[auto_auto_minmax(0,1fr)] items-center gap-x-3 gap-y-2 text-[15px]">
        <dt className="text-ink-3">now</dt>
        <dd className={`text-right font-semibold tabular-nums ${inkOf(site.before)}`}>{site.before}</dd>
        <dd>
          <Budget lookups={site.before} />
        </dd>
        <dt className="text-ink-3">inside</dt>
        {gone ? (
          <dd className="col-span-2 text-fail">{site.permerror ? `permerror on the path through ${vendor}` : 'its own record is the one that stops existing'}</dd>
        ) : (
          <>
            <dd className={`text-right font-semibold tabular-nums ${after > LIMIT ? 'text-fail' : ''}`}>{after}</dd>
            <dd>
              <Budget lookups={after} />
            </dd>
          </>
        )}
      </dl>
      {!gone && site.later && site.sender && (
        <p className="mt-5 text-[15px] leading-relaxed text-ink-2">
          <span className="font-medium text-ink">{site.sender}</span> goes past 10 without reaching <span className="font-medium text-ink">{vendor}</span>. It is listed after it, so the extra lookup is spent before{' '}
          <span className="font-medium text-ink">{site.sender}</span> is evaluated.
        </p>
      )}

      {detail.error && <p className="mt-4 text-sm text-fail">{detail.error}</p>}
      {d && (
        <div>
          {paths.length > 0 && (
            <div className="mt-6">
              <Heading>
                {paths.length === 1 ? 'The path' : `${paths.length} paths`} from {site.seed} to {vendor}
              </Heading>
              {site.via && (
                <p className="mt-1 text-[15px] text-ink-2">
                  {site.seed} does not name {vendor}: it arrives inside <span className="font-medium text-ink">{site.via.join(', ')}</span>.
                </p>
              )}
              <div className="mt-3 space-y-2">
                {paths.slice(0, 6).map((p) => (
                  <Chain key={p.join('>')} path={p} scenario={scenario} />
                ))}
                {paths.length > 6 && <p className="text-[13px] text-ink-3">and {paths.length - 6} more</p>}
              </div>
            </div>
          )}
          <div className="mt-6">
            <div className="flex items-baseline justify-between gap-4">
              <Heading>{gone ? 'What a check returns, per sender' : 'Lookups each sender needs on its path'}</Heading>
              {!gone && <span className="shrink-0 text-[13px] text-ink-3">now → inside</span>}
            </div>
            <ul className="mt-2 text-[15px]">
              {senders.map((s, i) => {
                const max = s.max_lookups as number;
                const before = was.get(s.pos);
                const changed = !gone && before !== range(s);
                // A missing include ends the check: this sender's mail returns permerror. The title says why.
                const stops = gone && firstReach >= 0 && i >= firstReach;
                const why =
                  s.sender === vendor
                    ? 'finds no record there'
                    : reaching.has(String(s.sender))
                      ? `reaches ${vendor}`
                      : `listed after ${String(senders[firstReach]?.sender)}: the check stops at ${vendor} first`;
                return (
                  <li
                    key={String(s.pos)}
                    title={stops ? `Mail through ${String(s.sender)} ${why} and returns permerror` : `Mail through ${String(s.sender)} needs ${range(s)} of 10 allowed lookups on this path`}
                    className={`flex items-baseline gap-3 py-1 ${stops || changed || reaching.has(String(s.sender)) ? '' : 'opacity-45'}`}
                  >
                    <span className="min-w-0 flex-1 truncate text-ink">{String(s.sender)}</span>
                    {stops ? (
                      <span className="shrink-0 font-medium text-fail">permerror</span>
                    ) : (
                      <span className="shrink-0 tabular-nums">
                        {changed && before && <span className="text-ink-3">{before} → </span>}
                        <span className={max > LIMIT ? 'font-semibold text-fail' : max >= 9 ? 'font-semibold text-edge-ink' : 'text-ink'}>{range(s)}</span>
                      </span>
                    )}
                  </li>
                );
              })}
              {gone && site.permerror ? (
                <li className="flex items-baseline gap-3 py-1">
                  <span className="min-w-0 flex-1 text-ink-2">Mail that matches no include</span>
                  <span className="shrink-0 font-medium text-fail">permerror</span>
                </li>
              ) : (
                !gone &&
                after > LIMIT &&
                !senders.some((s) => (s.max_lookups as number) > LIMIT) && (
                  <li className="flex items-baseline gap-3 py-1">
                    <span className="min-w-0 flex-1 text-ink-2">Mail that matches no include</span>
                    <span className="shrink-0 font-semibold text-fail tabular-nums">{after}</span>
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
    <ol className="flex flex-wrap items-center gap-x-1.5 gap-y-1.5 text-[13px]">
      {path.map((name, i) => {
        const changed = i === path.length - 1;
        return (
          <li key={i} className="flex min-w-0 items-center gap-1.5">
            {i > 0 && (
              <span className="text-ink-3" aria-hidden>
                →
              </span>
            )}
            <span className={`min-w-0 rounded-[6px] px-2 py-1 [overflow-wrap:anywhere] ${changed ? 'bg-fail/10 font-medium text-fail' : i === 0 ? 'bg-sunk font-medium text-ink' : 'bg-sunk text-ink-2'}`}>
              {name}
              {changed && <span className="ml-1.5 font-normal">{scenario === 'plus_one' ? '+1 lookup' : 'does not exist'}</span>}
            </span>
          </li>
        );
      })}
    </ol>
  );
}
