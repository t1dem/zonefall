import { useRelate } from '../useRelate';
import type { Impact as Change, Row, Site } from '../engine/client';
import type { Scenario } from '../engine/writes';
import { href } from '../route';
import { Budget, LIMIT } from '../ui/Meter';
import { Skyline } from '../ui/Skyline';
import { Proof } from '../ui/Proof';
import { Cypher } from '../ui/Cypher';
import { Heading, fmt, range } from '../ui/bits';
import { AddPreview } from './AddPreview';

const SCENARIOS: Scenario[] = ['plus_one', 'nxdomain', 'add_vendor'];

export function WhatIf({ vendor, params, me }: { vendor: string; params: URLSearchParams; me: string }) {
  const asked = params.get('change') as Scenario;
  const change = SCENARIOS.includes(asked) ? asked : 'plus_one';
  const to = params.get('to') || me;
  const vendors = useRelate('run', 'top_vendors');
  const tabs: [Scenario, string, string][] = [
    ['plus_one', 'It costs one more lookup', href('what-if', vendor)],
    ['nxdomain', 'It stops existing', href('what-if', vendor, { change: 'nxdomain' })],
    ['add_vendor', `I add it to ${to}`, href('what-if', vendor, { change: 'add_vendor', to })],
  ];

  return (
    <div className="grid gap-10 lg:grid-cols-[250px_minmax(0,1fr)] lg:gap-0">
      <nav aria-labelledby="records-heading" className="order-2 min-w-0 lg:sticky lg:top-[4.5rem] lg:order-1 lg:max-h-[calc(100dvh-6rem)] lg:self-start lg:overflow-y-auto lg:border-r lg:border-line lg:pr-3">
        <Heading>
          <span id="records-heading">Records the top sites depend on</span>
        </Heading>
        <ul className="mt-2 -mx-2 max-h-[420px] overflow-y-auto lg:max-h-none">
          {vendors.data?.rows.map((v) => (
            <li key={String(v.name)}>
              <a
                href={href('what-if', String(v.name), change === 'add_vendor' ? { change, to } : { change })}
                aria-current={v.name === vendor ? 'page' : undefined}
                className={`flex items-center gap-3 rounded-sm px-2 py-1.5 text-[13px] ${v.name === vendor ? 'bg-sunk text-ink' : 'text-ink-2 hover:bg-sunk/60 hover:text-ink'}`}
              >
                <span className="min-w-0 flex-1 truncate font-mono">{String(v.name)}</span>
                <span className="shrink-0 text-xs tabular-nums text-ink-3">{fmt(v.seeds)}</span>
              </a>
            </li>
          ))}
        </ul>
        {vendors.data && <Cypher runs={[vendors.data]} />}
      </nav>

      <section className="order-1 min-w-0 lg:order-2 lg:pl-8">
        <p className="text-sm text-ink-3">What if this record changes</p>
        <h1 className="mt-0.5 font-mono text-2xl font-semibold tracking-tight [overflow-wrap:anywhere] sm:text-[28px]">{vendor}</h1>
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

function Impact({ scenario, vendor, site }: { scenario: Change; vendor: string; site: string | null }) {
  const impact = useRelate('impact', scenario, vendor);
  if (impact.error) {
    return (
      <p role="alert" className="text-fail">
        The transaction failed: {impact.error}
      </p>
    );
  }
  if (!impact.data) return <p className="text-ink-3">Running the change inside a transaction…</p>;

  const data = impact.data;
  const hit = data.scenario === 'plus_one' ? data.sites.filter((s) => s.crossed) : data.sites;
  const current = data.sites.find((s) => s.seed === site) ?? hit[0] ?? null;
  const select = (seed: string) => location.replace(href('what-if', vendor, { change: scenario === 'plus_one' ? null : scenario, site: seed }));

  return (
    <div className={`transition-opacity ${impact.loading ? 'opacity-60' : ''}`}>
      {data.sites.length === 0 ? (
        <p className="text-lg text-ink-2">No site in the snapshot reaches {data.vendor}, so this change moves nothing.</p>
      ) : (
        <>
          <p className="flex flex-wrap items-baseline gap-x-3">
            <span className={`text-[64px] leading-none font-semibold tracking-tighter tabular-nums sm:text-[80px] ${hit.length > 0 ? 'text-fail' : 'text-ok'}`}>{fmt(hit.length)}</span>
            <span className="max-w-2xl text-lg text-ink-2">
              {data.scenario === 'plus_one'
                ? `of the ${fmt(data.sites.length)} sites that reach ${data.vendor} would need more than 10 allowed lookups, read to the end`
                : `sites reach ${data.vendor}. A check that gets to it would return permerror.`}
            </span>
          </p>
          {data.agrees && <Agrees agrees={data.agrees.rows} sites={hit} />}
          <div className="mt-7">
            <Skyline key={`${data.scenario} ${data.vendor}`} sites={data.sites} scenario={data.scenario} selected={current?.seed ?? null} onSelect={select} />
          </div>
          <div className="mt-8 grid gap-8 xl:grid-cols-2">
            <SiteList sites={hit} scenario={data.scenario} selected={current?.seed ?? null} onSelect={select} />
            {current && <Detail scenario={data.scenario} vendor={data.vendor} site={current} />}
          </div>
        </>
      )}
      <Proof
        proof={data.proof}
        reads={[
          ['radius', `${fmt(data.after.rows.length)} sites, lookups inside the change`],
          ...(data.senders.length > 0 ? [['senders', `once per site past 10, ${data.senders.length}×`] as [string, string]] : []),
        ]}
      />
      <Cypher
        runs={[data.before, data.after, ...data.senders.slice(0, 1), ...(data.agrees ? [data.agrees] : [])]}
        note={`radius.cypher ran before the change and inside the transaction.${data.senders.length > 1 ? ` senders.cypher ran once per site, ${data.senders.length} times; the first run is shown.` : ''}`}
      />
    </div>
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
  if (sites.length === 0) return <p className="text-ink-2">Every site that reaches it stays within 10 lookups.</p>;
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
              {scenario === 'plus_one' && <span className="block truncate text-xs text-ink-3">{s.sender ? `mail through ${s.sender}` : 'mail that matches no include'}</span>}
            </span>
            <span className={`w-14 shrink-0 text-right text-xs tabular-nums ${s.after > LIMIT ? 'text-fail' : 'text-ink-2'}`}>
              {scenario === 'plus_one' ? `${s.needs} of 10` : `${s.after}`}
            </span>
            <span className="hidden sm:block">
              <Budget lookups={s.after} added={Math.max(0, s.after - s.before)} />
            </span>
          </button>
        </li>
      ))}
    </ol>
  );
}

/** One site under the change: the chains that reach the record, and its sender paths before and inside it. */
function Detail({ scenario, vendor, site }: { scenario: Change; vendor: string; site: Site }) {
  const detail = useRelate('detail', scenario, vendor, site.seed);
  const d = detail.data;
  const paths = (d?.paths.rows ?? []).map((r) => r.path as string[]);
  const reaching = new Set(paths.map((p) => p[1]));
  const was = new Map(d?.before.senders.rows.map((s) => [s.pos, range(s)]));
  const after = d ? Number(d.after.lookups.rows[0]?.lookups) : site.after;

  return (
    <section aria-live="polite" aria-label={`${site.seed} under this change`} className="min-w-0 rounded-md border border-line bg-surface p-4 sm:p-5">
      <div className="flex flex-wrap items-baseline gap-x-3 gap-y-1">
        <h2 className="min-w-0 font-mono text-lg font-semibold [overflow-wrap:anywhere]">{site.seed}</h2>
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
        <dd className={`text-right tabular-nums ${after > LIMIT ? 'text-fail' : ''}`}>{after}</dd>
        <dd>
          <Budget lookups={after} added={Math.max(0, after - site.before)} />
        </dd>
      </dl>

      {detail.error && <p className="mt-4 text-sm text-fail">{detail.error}</p>}
      {d && (
        <div className={detail.loading ? 'opacity-60' : ''}>
          <div className="mt-5">
            <Heading>
              {paths.length === 1 ? 'The path' : `${paths.length} paths`} from {site.seed} to {vendor}
            </Heading>
            <div className="mt-2 space-y-2">
              {paths.slice(0, 6).map((p) => (
                <Chain key={p.join('>')} path={p} scenario={scenario} />
              ))}
              {paths.length > 6 && <p className="text-xs text-ink-3">and {paths.length - 6} more</p>}
            </div>
          </div>
          <div className="mt-5">
            <Heading>Sender paths, inside the change</Heading>
            <ul className="mt-2 space-y-1.5 text-sm leading-relaxed text-ink-2">
              {d.after.senders.rows.map((s) => {
                const before = was.get(s.pos);
                const changed = before !== range(s);
                const max = s.max_lookups as number;
                return (
                  <li key={String(s.pos)} className={`[overflow-wrap:anywhere] ${changed || reaching.has(String(s.sender)) ? '' : 'opacity-50'}`}>
                    Mail through <span className="font-mono text-[13px] text-ink">{String(s.sender)}</span>{' '}
                    {scenario === 'nxdomain' && reaching.has(String(s.sender)) ? (
                      <>
                        reaches <span className="font-mono text-[13px]">{vendor}</span>: a check that gets there <span className="text-fail">returns permerror</span>.
                      </>
                    ) : (
                      <>
                        needs <span className={max > LIMIT ? 'text-fail' : max >= 9 ? 'text-edge' : 'text-ink'}>{range(s)}</span> of 10 allowed lookups on this path
                        {changed && before && <span className="text-ink-3"> (now {before})</span>}.
                      </>
                    )}
                  </li>
                );
              })}
              {after > LIMIT && !d.after.senders.rows.some((s) => (s.max_lookups as number) > LIMIT) && (
                <li>
                  Mail that matches no include needs <span className="text-fail">{after}</span> of 10 allowed lookups.
                </li>
              )}
            </ul>
          </div>
          <Cypher runs={[d.paths, d.after.senders]} note="senders.cypher ran before the change and inside a transaction that was rolled back." />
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
              {changed && <span className="ml-1.5 font-sans text-[11px]">{scenario === 'plus_one' ? '+1 lookup' : 'gone'}</span>}
            </span>
          </li>
        );
      })}
    </ol>
  );
}
