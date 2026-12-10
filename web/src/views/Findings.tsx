import { Children, useState, type ReactNode } from 'react';
import { useRelate } from '../useRelate';
import { relate, type Run } from '../engine/client';
import { href } from '../route';
import { plural, toneOf } from '../ui/Meter';
import { Cypher } from '../ui/Cypher';
import { fmt } from '../ui/bits';
import { Counting } from '../ui/Counting';

type Site = { seed: string; rank: number; lookups: number };

const QUERIES = ['stats', 'over_limit', 'on_edge', 'worst_plus_one', 'top_vendors', 'top_operators', 'dangling_from_seeds'];

/**
 * Runs the page's queries ahead of a visit (the worker keeps their results), one after another so a
 * click elsewhere waits for one query at most, not for all seven (about 0.8 s together).
 */
export async function prefetchFindings() {
  for (const query of QUERIES) await relate('run', query).catch(() => {});
}

export function Findings() {
  const info = useRelate('info');
  const stats = useRelate('run', 'stats');
  const over = useRelate('run', 'over_limit');
  const edge = useRelate('run', 'on_edge');
  const worst = useRelate('run', 'worst_plus_one');
  const vendors = useRelate('run', 'top_vendors');
  const operators = useRelate('run', 'top_operators');
  const dangling = useRelate('run', 'dangling_from_seeds');
  // The page appears in one piece once every query is in, instead of shifting as each list lands.
  const runs = [stats, over, edge, worst, vendors, operators, dangling];
  const error = runs.find((r) => r.error)?.error;
  const s = runs.every((r) => r.data) ? stats.data!.rows[0] : undefined;
  // The operator with the most sites none of whose records the per-record ranking lists. A record belongs
  // to an operator when it is the operator's registrable domain or a name under it.
  const ranked = vendors.data?.rows.map((v) => String(v.name)) ?? [];
  const hidden = vendors.data && operators.data?.rows.find((o) => !ranked.some((n) => n === o.operator || n.endsWith(`.${String(o.operator)}`)));

  if (info.data && !info.data.snapshot) {
    return <p className="max-w-2xl text-lg text-ink-2">The snapshot of the top sites did not load, so there are no findings to show. Check still works: it asks DNS live.</p>;
  }

  return (
    <div>
      {s ? (
        <h1 className="max-w-4xl text-3xl font-semibold tracking-tight text-balance sm:text-4xl">SPF records of the top {fmt(s.seeds)} sites, as one graph</h1>
      ) : (
        !error && <Counting>Loading the snapshot of the top sites into Relate…</Counting>
      )}
      {error && <p className="mt-2 text-fail">{error}</p>}
      {s && (
        <>
          <dl className="mt-8 grid grid-cols-2 gap-x-6 gap-y-6 rounded-2xl bg-surface p-6 sm:grid-cols-3 lg:grid-cols-5 lg:p-8">
            <Stat value={s.seeds_with_spf} label={`of ${fmt(s.seeds)} publish SPF`} />
            <Stat value={s.over_limit} label="need more than 10 lookups" tone="text-fail" />
            <Stat value={s.on_edge} label="need 9 or 10" tone="text-edge" />
            <Stat value={s.dangling_targets} label="include targets that do not exist" />
            <Stat value={s.deepest_chain} label="hops in the deepest chain" />
          </dl>
          <Cypher runs={[stats.data!]} />

          <div className="mt-14 grid gap-x-14 gap-y-14 lg:grid-cols-2 2xl:grid-cols-3">
            <Sites title="Already over the limit" note="Read to the end, their record needs more than 10 allowed lookups. A check that gets that far returns permerror." run={over.data} />
            <Sites title="On the edge" note="They need 9 or 10 of 10 allowed lookups, read to the end. One or two more anywhere in their tree and the last sender is past 10." run={edge.data} />
            <List title="One more lookup here moves the most sites past 10" note="If this record cost one lookup more, this many sites would need more than 10." run={worst.data}>
              {worst.data?.rows.map((w) => (
                <Row key={String(w.name)} href={href('what-if', String(w.name))}>
                  <span className="min-w-0 flex-1 truncate text-ink">{String(w.name)}</span>
                  <span className="shrink-0 text-[13px] font-medium tabular-nums text-fail">{fmt(w.seeds_past_10)} sites</span>
                </Row>
              ))}
            </List>
            <List title="Records the most sites depend on" run={vendors.data}>
              {vendors.data?.rows.map((v) => (
                <Row key={String(v.name)} href={href('what-if', String(v.name))}>
                  <span className="min-w-0 flex-1 truncate text-ink">{String(v.name)}</span>
                  <span className="shrink-0 text-[13px] tabular-nums text-ink-3">{fmt(v.seeds)} sites</span>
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
                  <span className="min-w-0 flex-1 truncate text-ink">{String(o.operator)}</span>
                  <span className="shrink-0 text-[13px] tabular-nums text-ink-3">{plural(Number(o.records), 'record')}</span>
                  <span className="w-20 shrink-0 text-right text-[13px] font-medium tabular-nums text-ink-2">{fmt(o.sites)} sites</span>
                </Row>
              ))}
            </List>
            <List title="Includes that lead nowhere" note="The chain ends in a name that does not exist or has no SPF record." run={dangling.data}>
              {dangling.data?.rows.map((d) => {
                const path = d.path as string[];
                return (
                  <Row key={path.join('>')} href={href('check', String(d.seed))}>
                    <span className="w-12 shrink-0 text-[13px] tabular-nums text-ink-3">#{fmt(d.rank)}</span>
                    <span className="min-w-0 flex-1 [overflow-wrap:anywhere]">
                      <span className="text-ink">{String(d.seed)}</span>
                      <span className="text-ink-3"> → {path.slice(1).join(' → ')}</span>
                      {Boolean(d.redacted) && <span className="text-[13px] text-ink-3"> (withheld)</span>}
                    </span>
                    <span className="shrink-0 text-[13px] font-medium text-fail">{d.status === 'nxdomain' ? 'does not exist' : 'no SPF'}</span>
                  </Row>
                );
              })}
            </List>
          </div>
        </>
      )}
    </div>
  );
}

function Stat({ value, label, tone = '' }: { value: unknown; label: string; tone?: string }) {
  return (
    // Reversed so the number reads first; justify-end keeps it at the top when a neighbour's label is longer.
    <div className="flex flex-col-reverse justify-end">
      <dt className="mt-1.5 text-[15px] leading-snug text-ink-2">{label}</dt>
      <dd className={`text-4xl font-semibold tracking-tight tabular-nums ${tone}`}>{fmt(value)}</dd>
    </div>
  );
}

function Sites({ title, note, run }: { title: string; note: string; run?: Run }) {
  return (
    <List title={title} note={note} run={run}>
      {(run?.rows as Site[] | undefined)?.map((s) => (
        <Row key={s.seed} href={href('check', s.seed)}>
          <span className="w-12 shrink-0 text-[13px] tabular-nums text-ink-3">#{fmt(s.rank)}</span>
          <span className="min-w-0 flex-1 truncate text-ink">{s.seed}</span>
          <span className={`shrink-0 text-right text-[15px] font-semibold tabular-nums ${toneOf(s.lookups)}`}>
            {s.lookups}
            <span className="font-normal text-ink-3"> of 10</span>
          </span>
        </Row>
      ))}
    </List>
  );
}

const FIRST = 8;

function List({ title, note, run, children }: { title: string; note?: string; run?: Run; children: ReactNode }) {
  const rows = Children.toArray(children);
  const [all, setAll] = useState(false);
  return (
    <section className="min-w-0">
      <div className="flex items-baseline justify-between gap-3">
        <h2 className="text-lg font-semibold tracking-tight">{title}</h2>
        {run && <span className="text-[15px] tabular-nums text-ink-3">{fmt(run.rows.length)}</span>}
      </div>
      {note && <p className="mt-1.5 text-[15px] leading-relaxed text-ink-2">{note}</p>}
      {/* Opened, the list scrolls in place, about twelve rows high: the page keeps its length and Show fewer stays in reach. */}
      <ul className={`-mx-2 mt-4 ${all ? 'quiet-scroll max-h-[480px] overflow-y-auto' : ''}`}>{all ? rows : rows.slice(0, FIRST)}</ul>
      {rows.length > FIRST && (
        <button onClick={() => setAll(!all)} className="tap mt-2 -mb-2.5 py-2.5 text-[14px] font-medium text-accent hover:underline hover:underline-offset-4">
          {all ? 'Show fewer' : `Show all ${fmt(rows.length)}`}
        </button>
      )}
      {run && <Cypher runs={[run]} />}
    </section>
  );
}

function Row({ href, children }: { href?: string; children: ReactNode }) {
  const row = 'flex items-center gap-3 rounded-lg px-2 py-2 pointer-coarse:py-[11px] text-[15px] text-ink-2';
  return (
    <li>
      {href ? (
        <a href={href} className={`${row} hover:bg-surface`}>
          {children}
        </a>
      ) : (
        <div className={row}>{children}</div>
      )}
    </li>
  );
}
