import type { ReactNode } from 'react';
import { useRelate } from '../useRelate';
import type { Run } from '../engine/client';
import { href } from '../route';
import { Budget, plural } from '../ui/Meter';
import { Cypher } from '../ui/Cypher';
import { fmt } from '../ui/bits';

type Site = { seed: string; rank: number; lookups: number };

export function Findings() {
  const info = useRelate('info');
  const stats = useRelate('run', 'stats');
  const over = useRelate('run', 'over_limit');
  const edge = useRelate('run', 'on_edge');
  const worst = useRelate('run', 'worst_plus_one');
  const vendors = useRelate('run', 'top_vendors');
  const operators = useRelate('run', 'top_operators');
  const dangling = useRelate('run', 'dangling_from_seeds');
  const s = stats.data?.rows[0];
  // The operator with the most sites none of whose records the per-record ranking lists. A record belongs
  // to an operator when it is the operator's registrable domain or a name under it.
  const ranked = vendors.data?.rows.map((v) => String(v.name)) ?? [];
  const hidden = vendors.data && operators.data?.rows.find((o) => !ranked.some((n) => n === o.operator || n.endsWith(`.${String(o.operator)}`)));

  if (info.data && !info.data.snapshot) {
    return <p className="max-w-2xl text-lg text-ink-2">The snapshot of the top sites did not load, so there are no findings to show. Check still works: it asks DNS live.</p>;
  }

  return (
    <div>
      <h1 className="max-w-3xl text-2xl font-semibold tracking-tight text-balance sm:text-[28px]">
        {s ? `SPF records of the top ${fmt(s.seeds)} sites, as one graph` : 'Loading the snapshot into Relate…'}
      </h1>
      {stats.error && <p className="mt-2 text-fail">{stats.error}</p>}
      {s && (
        <>
          <dl className="mt-6 grid grid-cols-2 gap-x-6 gap-y-5 sm:grid-cols-3 lg:grid-cols-5">
            <Stat value={s.seeds_with_spf} label={`of ${fmt(s.seeds)} publish SPF`} />
            <Stat value={s.over_limit} label="need more than 10 lookups" tone="text-fail" />
            <Stat value={s.on_edge} label="need 9 or 10" tone="text-edge" />
            <Stat value={s.dangling_targets} label="include targets that do not exist" />
            <Stat value={s.deepest_chain} label="hops in the deepest chain" />
          </dl>
          <Cypher runs={[stats.data!]} />
        </>
      )}

      <div className="mt-8 grid gap-x-8 gap-y-10 lg:grid-cols-2 2xl:grid-cols-3">
        <Sites title="Already over the limit" note="Read to the end, their record needs more than 10 allowed lookups. A check that gets that far returns permerror." run={over.data} />
        <Sites title="On the edge" note="They need 9 or 10 of 10 allowed lookups, read to the end. One or two more anywhere in their tree and the last sender is past 10." run={edge.data} />
        <List title="One more lookup here moves the most sites past 10" note="If this record cost one lookup more, this many sites would need more than 10." run={worst.data}>
          {worst.data?.rows.map((w) => (
            <Row key={String(w.name)} href={href('what-if', String(w.name))}>
              <span className="min-w-0 flex-1 truncate font-mono text-[13px]">{String(w.name)}</span>
              <span className="shrink-0 text-xs tabular-nums text-fail">{fmt(w.seeds_past_10)} sites</span>
            </Row>
          ))}
        </List>
        <List title="Records the most sites depend on" run={vendors.data}>
          {vendors.data?.rows.map((v) => (
            <Row key={String(v.name)} href={href('what-if', String(v.name))}>
              <span className="min-w-0 flex-1 truncate font-mono text-[13px]">{String(v.name)}</span>
              <span className="shrink-0 text-xs tabular-nums text-ink-3">{fmt(v.seeds)} sites</span>
            </Row>
          ))}
        </List>
        <List
          title="Operators the most sites depend on"
          note={
            hidden
              ? `Counted across all of an operator's records. ${hidden.operator} runs ${fmt(hidden.records)} records and none of them is among the ${ranked.length} in the per-record ranking, yet ${fmt(hidden.sites)} sites evaluate at least one.`
              : "Counted across all of an operator's records, so one operator behind many small records ranks by every site it reaches."
          }
          run={operators.data}
        >
          {operators.data?.rows.map((o) => (
            <Row key={String(o.operator)}>
              <span className="min-w-0 flex-1 truncate font-mono text-[13px]">{String(o.operator)}</span>
              <span className="shrink-0 text-xs tabular-nums text-ink-3">{plural(Number(o.records), 'record')}</span>
              <span className="w-20 shrink-0 text-right text-xs tabular-nums text-ink-2">{fmt(o.sites)} sites</span>
            </Row>
          ))}
        </List>
        <List title="Includes that lead nowhere" note="The chain ends in a name that does not exist or has no SPF record." run={dangling.data}>
          {dangling.data?.rows.map((d) => {
            const path = d.path as string[];
            return (
              <Row key={path.join('>')} href={href('check', String(d.seed))}>
                <span className="w-12 shrink-0 font-mono text-xs tabular-nums text-ink-3">#{fmt(d.rank)}</span>
                <span className="min-w-0 flex-1 font-mono text-[13px] [overflow-wrap:anywhere]">
                  <span className="text-ink">{String(d.seed)}</span>
                  <span className="text-ink-3"> → {path.slice(1).join(' → ')}</span>
                  {Boolean(d.redacted) && <span className="font-sans text-xs text-ink-3"> (withheld)</span>}
                </span>
                <span className="shrink-0 text-xs text-fail">{d.status === 'nxdomain' ? 'does not exist' : 'no SPF'}</span>
              </Row>
            );
          })}
        </List>
      </div>
    </div>
  );
}

function Stat({ value, label, tone = '' }: { value: unknown; label: string; tone?: string }) {
  return (
    <div className="flex flex-col-reverse">
      <dt className="mt-1 text-sm text-ink-3">{label}</dt>
      <dd className={`text-4xl font-semibold tracking-tight tabular-nums ${tone}`}>{fmt(value)}</dd>
    </div>
  );
}

function Sites({ title, note, run }: { title: string; note: string; run?: Run }) {
  return (
    <List title={title} note={note} run={run}>
      {(run?.rows as Site[] | undefined)?.map((s) => (
        <Row key={s.seed} href={href('check', s.seed)}>
          <span className="w-12 shrink-0 font-mono text-xs tabular-nums text-ink-3">#{fmt(s.rank)}</span>
          <span className="min-w-0 flex-1 truncate font-mono text-[13px]">{s.seed}</span>
          <span className="w-6 shrink-0 text-right text-xs tabular-nums text-ink-2">{s.lookups}</span>
          <Budget lookups={s.lookups} />
        </Row>
      ))}
    </List>
  );
}

function List({ title, note, run, children }: { title: string; note?: string; run?: Run; children: ReactNode }) {
  return (
    <section className="min-w-0">
      <div className="flex items-baseline justify-between gap-3">
        <h2 className="text-[15px] font-semibold">{title}</h2>
        {run && <span className="text-sm tabular-nums text-ink-3">{fmt(run.rows.length)}</span>}
      </div>
      {note && <p className="mt-1 text-sm text-ink-3">{note}</p>}
      <ul className="mt-3 max-h-[380px] overflow-y-auto border-t border-line">{children}</ul>
      {run && <Cypher runs={[run]} />}
    </section>
  );
}

function Row({ href, children }: { href?: string; children: ReactNode }) {
  const row = 'flex items-center gap-3 border-b border-line/60 px-1 py-2 text-sm text-ink-2';
  return (
    <li>
      {href ? (
        <a href={href} className={`${row} hover:bg-sunk/60 hover:text-ink`}>
          {children}
        </a>
      ) : (
        <div className={row}>{children}</div>
      )}
    </li>
  );
}
