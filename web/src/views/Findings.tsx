import type { ReactNode } from 'react';
import { useRelate } from '../useRelate';
import type { Run } from '../engine/client';
import { Budget } from '../ui/Meter';
import { Cypher } from '../ui/Cypher';
import { Card, fmt } from '../ui/bits';

type Site = { seed: string; rank: number; lookups: number };

export function Findings() {
  const stats = useRelate('run', 'stats');
  const over = useRelate('run', 'over_limit');
  const edge = useRelate('run', 'on_edge');
  const vendors = useRelate('run', 'top_vendors');
  const dangling = useRelate('run', 'dangling_from_seeds');
  const s = stats.data?.rows[0];

  return (
    <div>
      <h1 className="max-w-3xl text-2xl font-semibold tracking-tight text-balance sm:text-3xl">
        {s ? `The graph behind the preview: SPF records of the top ${fmt(s.seeds)} sites` : 'Loading the snapshot into Relate…'}
      </h1>
      {stats.error && <p className="mt-2 text-fail">{stats.error}</p>}
      {s && (
        <>
          <dl className="mt-6 grid grid-cols-2 gap-x-6 gap-y-5 sm:grid-cols-5">
            <Stat value={s.seeds_with_spf} label={`of ${fmt(s.seeds)} publish SPF`} />
            <Stat value={s.over_limit} label="over 10 lookups" tone="text-fail" />
            <Stat value={s.on_edge} label="at 9 or 10" tone="text-edge-ink" />
            <Stat value={s.dangling_targets} label="include targets that do not exist" />
            <Stat value={s.deepest_chain} label="hops in the deepest chain" />
          </dl>
          <Cypher runs={[stats.data!]} />
        </>
      )}

      <div className="mt-8 grid gap-5 lg:grid-cols-2 lg:gap-6">
        <Sites title="Already over the limit" note="Read to the end, their record needs more than 10 allowed lookups. A check that gets that far returns permerror." run={over.data} />
        <Sites title="On the edge" note="One more lookup anywhere in their tree and the last sender needs 11 of 10 allowed lookups." run={edge.data} />
        <List title="Records the most sites depend on" run={vendors.data}>
          {vendors.data?.rows.map((v) => (
            <Row key={String(v.name)} href={`#/check/${v.name}`}>
              <span className="min-w-0 flex-1 truncate font-medium">{String(v.name)}</span>
              <span className="shrink-0 text-xs tabular-nums text-ink-2">{fmt(v.seeds)} sites</span>
              <a href={`#/what-if/${v.name}`} className="relative z-10 shrink-0 text-xs text-ink-3 hover:text-ink">
                what if
              </a>
            </Row>
          ))}
        </List>
        {/* Shown once queries/dangling_from_seeds.cypher exists; the worker throws while it does not. */}
        {!dangling.error && (
        <List title="Includes that point at nothing" note="The chain ends in a name that does not exist or has no SPF record. Names anyone could register are withheld." run={dangling.data}>
          {dangling.data?.rows.map((d) => {
            const path = d.path as string[];
            return (
              <Row key={path.join('>')} href={`#/check/${d.seed}`}>
                <span className="w-12 shrink-0 text-xs tabular-nums text-ink-3">#{fmt(d.rank)}</span>
                <span className="min-w-0 flex-1 truncate">
                  <span className="font-medium">{String(d.seed)}</span>
                  <span className="text-ink-3"> → {path.slice(1).join(' → ')}</span>
                </span>
                <span className="shrink-0 text-xs text-fail">{d.status === 'nxdomain' ? 'missing' : 'no SPF'}</span>
              </Row>
            );
          })}
        </List>
        )}
      </div>
    </div>
  );
}

function Stat({ value, label, tone = '' }: { value: unknown; label: string; tone?: string }) {
  return (
    <div>
      <dd className={`text-3xl font-semibold tracking-tight tabular-nums sm:text-4xl ${tone}`}>{fmt(value)}</dd>
      <dt className="mt-1 text-sm text-ink-2">{label}</dt>
    </div>
  );
}

function Sites({ title, note, run }: { title: string; note: string; run?: Run }) {
  return (
    <List title={title} note={note} run={run}>
      {(run?.rows as Site[] | undefined)?.map((s) => (
        <Row key={s.seed} href={`#/check/${s.seed}`}>
          <span className="w-12 shrink-0 text-xs tabular-nums text-ink-3">#{fmt(s.rank)}</span>
          <span className="min-w-0 flex-1 truncate font-medium">{s.seed}</span>
          <span className="w-6 shrink-0 text-right text-xs tabular-nums text-ink-2">{s.lookups}</span>
          <Budget lookups={s.lookups} />
        </Row>
      ))}
    </List>
  );
}

function List({ title, note, run, children }: { title: string; note?: string; run?: Run; children: ReactNode }) {
  return (
    <Card>
      <div className="flex items-baseline justify-between gap-3">
        <h2 className="font-semibold">{title}</h2>
        {run && <span className="text-sm tabular-nums text-ink-3">{fmt(run.rows.length)}</span>}
      </div>
      {note && <p className="mt-1 text-sm text-ink-2">{note}</p>}
      <ul className="mt-3 max-h-[360px] overflow-y-auto border-t border-line">{children}</ul>
      {run && <Cypher runs={[run]} />}
    </Card>
  );
}

function Row({ href, children }: { href: string; children: ReactNode }) {
  return (
    <li className="relative flex items-center gap-3 border-b border-line/60 py-2 text-sm hover:bg-sunk">
      <a href={href} className="absolute inset-0" aria-label="Open in Check" />
      {children}
    </li>
  );
}
