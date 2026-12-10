import { useState } from 'react';
import { useRelate } from '../useRelate';
import type { Result, Row } from '../engine/client';
import type { Scenario } from '../engine/writes';
import { Cypher } from '../ui/Cypher';
import { Card, Verdict, fmt } from '../ui/bits';

export function WhatIf({ vendor, me }: { vendor: string; me: string }) {
  const [scenario, setScenario] = useState<Scenario>('plus_one');
  const vendors = useRelate('run', 'top_vendors');
  const whatif = useRelate('whatif', scenario, vendor, me);
  const options: [Scenario, string][] = [
    ['plus_one', 'It costs one more lookup'],
    ['add_vendor', `I add it to ${me}`],
    ['nxdomain', 'It stops existing'],
  ];

  return (
    <div className="grid gap-5 lg:grid-cols-[320px_minmax(0,1fr)] lg:gap-6">
      <Card className="order-2 lg:order-1 lg:self-start">
        <h2 className="text-sm font-medium text-ink-2">Records the top sites depend on</h2>
        <ul className="mt-2 -mx-2 max-h-[440px] overflow-y-auto lg:max-h-[calc(100dvh-220px)]">
          {(vendors.data?.rows ?? []).map((v) => (
            <li key={String(v.name)}>
              <a
                href={`#/what-if/${encodeURIComponent(String(v.name))}`}
                className={`flex items-center gap-3 rounded-sm px-2 py-1.5 text-sm ${v.name === vendor ? 'bg-ink text-page' : 'hover:bg-sunk'}`}
              >
                <span className="min-w-0 flex-1 truncate">{String(v.name)}</span>
                <span className={`shrink-0 tabular-nums text-xs ${v.name === vendor ? 'text-page/70' : 'text-ink-3'}`}>{fmt(v.seeds)} sites</span>
              </a>
            </li>
          ))}
        </ul>
        {vendors.data && <Cypher runs={[vendors.data]} />}
      </Card>

      <Card className="order-1 lg:order-2">
        <p className="text-sm font-medium text-ink-2">What if this record changes</p>
        <h1 className="mt-1 text-xl font-semibold tracking-tight break-all sm:text-2xl">{vendor}</h1>
        <div className="mt-4 grid gap-1 rounded-md bg-sunk p-1 sm:inline-flex" role="radiogroup">
          {options.map(([id, label]) => (
            <button
              key={id}
              role="radio"
              aria-checked={scenario === id}
              onClick={() => setScenario(id)}
              className={`rounded-sm px-3 py-1.5 text-left text-sm font-medium ${scenario === id ? 'bg-surface text-ink shadow-card' : 'text-ink-2 hover:text-ink'}`}
            >
              {label}
            </button>
          ))}
        </div>

        <div className={`mt-6 transition-opacity ${whatif.loading ? 'opacity-50' : ''}`}>
          {whatif.error ? (
            <p className="text-fail">The transaction failed: {whatif.error}</p>
          ) : whatif.data ? (
            <Outcome result={whatif.data} scenario={scenario} vendor={vendor} me={me} />
          ) : (
            <p className="text-ink-2">Running the change in a transaction…</p>
          )}
        </div>
      </Card>
    </div>
  );
}

type Site = { seed: string; rank: number; lookups: number; sender?: string | null; needs?: number };

function Outcome({ result, scenario, vendor, me }: { result: Result<'whatif'>; scenario: Scenario; vendor: string; me: string }) {
  const { baseline, damage, agrees, paths } = result;
  return (
    <>
      {scenario === 'add_vendor' ? (
        <AddVendor before={baseline.rows[0]} after={damage.rows[0]} path={paths.sites[0]} vendor={vendor} me={me} />
      ) : (
        <Sites
          sites={(scenario === 'plus_one' ? paths.sites : (damage.rows as Site[])).toSorted((a, b) => a.rank - b.rank)}
          headline={scenario === 'plus_one' ? 'top sites would get a sender path that needs more than 10 allowed lookups' : `top sites include ${vendor}. A check that reaches it would return permerror.`}
          agrees={agrees?.rows}
        />
      )}
      <Transaction result={result} />
      <Cypher
        runs={[baseline, damage, ...paths.runs.slice(0, 1), ...(agrees ? [agrees] : [])]}
        note={`Read with the same named query before the change and inside the transaction.${paths.runs.length > 1 ? ` senders.cypher ran once per site, ${paths.runs.length} times; the first run is shown.` : ''}`}
      />
    </>
  );
}

function Sites({ sites, headline, agrees }: { sites: Site[]; headline: string; agrees?: Row[] }) {
  const same = agrees && agrees.length === sites.length && agrees.every((r) => sites.some((s) => s.seed === r.seed));
  return (
    <div>
      <p className="flex flex-wrap items-baseline gap-x-3">
        <span className={`text-6xl font-semibold tracking-tight tabular-nums ${sites.length > 0 ? 'text-fail' : ''}`}>{fmt(sites.length)}</span>
        <span className="text-lg text-ink-2">{headline}</span>
      </p>
      {agrees && (
        <p className={`mt-2 text-sm ${same ? 'text-ink-2' : 'text-fail'}`}>
          {same ? '✓ ' : '✗ '}
          <span className="font-mono text-xs">breaks_if_plus_one.cypher</span>, a read-only query over the same graph, finds {same ? 'the same' : 'different'} {fmt(agrees.length)} sites.
        </p>
      )}
      {sites.length > 0 && (
        <ol className="mt-4 max-h-[340px] overflow-y-auto border-t border-line">
          {sites.map((s) => (
            <li key={s.seed}>
              <a href={`#/check/${s.seed}`} className="flex items-baseline gap-3 border-b border-line/60 py-2 text-sm hover:bg-sunk">
                <span className="w-12 shrink-0 text-xs tabular-nums text-ink-3">#{fmt(s.rank)}</span>
                <span className="min-w-0 flex-1 sm:truncate">
                  <span className="font-medium">{s.seed}</span>
                  {s.sender !== undefined && (
                    <span className="block truncate text-xs text-ink-3 sm:inline sm:text-sm">
                      <span className="hidden sm:inline"> · </span>
                      {s.sender ? `mail through ${s.sender}` : 'mail no include matches'}
                    </span>
                  )}
                </span>
                <span className="shrink-0 text-xs tabular-nums text-ink-2">
                  {s.needs !== undefined ? <span className="text-fail">needs {s.needs} of 10</span> : `${s.lookups} lookups`}
                </span>
              </a>
            </li>
          ))}
        </ol>
      )}
    </div>
  );
}

function AddVendor({ before, after, path, vendor, me }: { before?: Row; after?: Row; path?: Site; vendor: string; me: string }) {
  if (!before || !after) return <p className="text-ink-2">{me} is not in the graph yet. Check it first.</p>;
  return (
    <div>
      <p className="flex flex-wrap items-baseline gap-x-3">
        <span className="text-6xl font-semibold tracking-tight tabular-nums text-ink-3">{String(before.lookups)}</span>
        <span className="text-3xl text-ink-3">→</span>
        <span className={`text-6xl font-semibold tracking-tight tabular-nums ${after.verdict === 'PERMERROR' ? 'text-fail' : ''}`}>{String(after.lookups)}</span>
        <span className="text-lg text-ink-2">lookups for {me}</span>
      </p>
      <p className="mt-3 flex flex-wrap items-center gap-2 text-sm text-ink-2">
        <Verdict verdict={String(before.verdict)} /> → <Verdict verdict={String(after.verdict)} />
        <span>
          {after.verdict === 'PERMERROR'
            ? `With include:${vendor}, mail matched through ${path?.sender ?? 'no include'} would need ${path?.needs ?? String(after.lookups)} of 10 allowed lookups and return permerror.`
            : `${me} can add include:${vendor} and stay under the limit.`}
        </span>
      </p>
    </div>
  );
}

function Transaction({ result }: { result: Result<'whatif'> }) {
  const { before, inside, after } = result.fingerprints;
  const changed = Object.entries(result.mutation.change).filter(([, n]) => n > 0);
  const step = 'grid gap-x-3 gap-y-0.5 py-1.5 sm:grid-cols-[5rem_minmax(0,1fr)_auto]';
  return (
    <div className="mt-6 rounded-md border border-line p-4 text-sm">
      <div className="flex flex-wrap items-baseline justify-between gap-2">
        <h2 className="font-medium">Ran as one Relate transaction, then rolled back</h2>
        <span className="text-xs tabular-nums text-ink-3">{result.ms.toFixed(0)} ms from begin to rollback</span>
      </div>
      <ol className="mt-2 font-mono text-xs text-ink-2">
        <li className={step}>
          <span className="text-ink">begin()</span>
        </li>
        <li className={step}>
          <span className="text-ink">change</span>
          <code className="min-w-0 flex-1 break-words whitespace-pre-wrap">{result.mutation.cypher}</code>
          <span className="text-ink-3">{changed.map(([k, n]) => `${k.replace(/_/g, ' ')}: ${n}`).join(', ')}</span>
        </li>
        <li className={step}>
          <span className="text-ink">read</span>
          <span>queries/{result.damage.query}.cypher</span>
          <span className="text-ink-3">{result.damage.rows.length} rows</span>
        </li>
        {result.paths.runs.length > 0 && (
          <li className={step}>
            <span className="text-ink">read</span>
            <span>queries/senders.cypher</span>
            <span className="text-ink-3">once per site, {result.paths.runs.length}×</span>
          </li>
        )}
        <li className={step}>
          <span className="text-ink">rollback()</span>
        </li>
      </ol>
      <div className="mt-3 grid grid-cols-3 gap-2 border-t border-line pt-3">
        {(
          [
            ['before', before],
            ['inside', inside],
            ['after', after],
          ] as const
        ).map(([label, f]) => (
          <div key={label} className="min-w-0">
            <div className="text-xs text-ink-3">{label}</div>
            <div className={`font-mono text-[13px] ${label === 'inside' ? 'text-fail' : label === 'after' && f.sha === before.sha ? 'text-ok' : ''}`}>{f.sha}</div>
            <div className="text-xs tabular-nums text-ink-3">
              {fmt(f.domains)} records
              <br />
              {fmt(f.edges)} edges
            </div>
          </div>
        ))}
      </div>
      <p className="mt-3 text-xs text-ink-2">
        {after.sha === before.sha
          ? 'SHA-256 of every record, include and redirect: identical before and after. The change existed only inside the transaction.'
          : 'The graph differs after rollback.'}
      </p>
    </div>
  );
}
