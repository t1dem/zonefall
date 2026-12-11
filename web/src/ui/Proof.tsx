import type { Result } from '../engine/client';
import { Chevron, fmt } from './bits';

type Proof = Result<'impact'>['proof'];

/** What ran inside the Relate transaction, and fingerprints showing the rollback left the graph as it was. */
export function Proof({ proof, reads }: { proof: Proof; reads: [string, string][] }) {
  const { before, inside, after } = proof.fingerprints;
  const changed = Object.entries(proof.change).filter(([, n]) => n > 0);
  const step = 'grid gap-x-4 gap-y-0.5 py-1 sm:grid-cols-[5.5rem_minmax(0,1fr)_auto]';
  const same = after.sha === before.sha;
  return (
    <details className="group mt-12 rounded-2xl bg-surface text-sm">
      <summary className="flex cursor-pointer list-none flex-wrap items-center gap-x-3 gap-y-1 px-5 py-4 select-none">
        <span className="flex items-baseline gap-2.5 text-[15px] font-semibold text-ink">
          <span className={`size-2 shrink-0 -translate-y-px rounded-full ${same ? 'bg-ok' : 'bg-fail'}`} />
          Ran as one Relate transaction, then rolled back
        </span>
        <span className="text-[14px] text-ink-2">{same ? 'graph identical afterwards' : 'graph differs after rollback'} · {proof.ms.toFixed(0)} ms</span>
        <Chevron className="ml-auto size-[18px] text-ink-3 group-open:rotate-90" />
      </summary>
      <div className="px-5 pb-5">
      <ol className="font-mono text-[12.5px] leading-relaxed text-ink-2">
        <li className={step}>
          <span className="text-ink">begin()</span>
        </li>
        <li className={step}>
          <span className="text-ink">change</span>
          <details className="group/write min-w-0">
            <summary className="tap inline-flex cursor-pointer list-none items-center gap-1 font-sans text-ink-3 hover:text-ink">
              <Chevron className="size-3.5 group-open/write:rotate-90" /> show write
            </summary>
            <code className="mt-1 block break-words whitespace-pre-wrap">{proof.cypher}</code>
          </details>
          <span className="text-ink-3">{changed.map(([k, n]) => `${k.replace(/_/g, ' ')}: ${n}`).join(', ')}</span>
        </li>
        {reads.map(([query, note]) => (
          <li key={query} className={step}>
            <span className="text-ink">read</span>
            <span>queries/{query}.cypher</span>
            <span className="text-ink-3">{note}</span>
          </li>
        ))}
        <li className={step}>
          <span className="text-ink">rollback()</span>
        </li>
      </ol>
      <p className="mt-4 flex flex-wrap items-baseline gap-x-2 gap-y-1 text-[13px] text-ink-3">
        <span>SHA-256 of the graph</span>
        {(
          [
            ['before', before, 'text-ink-2'],
            ['inside', inside, 'text-fail'],
            ['after', after, after.sha === before.sha ? 'text-ok-ink' : 'text-fail'],
          ] as const
        ).map(([label, f, tone], i) => (
          <span key={label} title={`${fmt(f.domains)} records, ${fmt(f.edges)} edges`}>
            {i > 0 && '→ '}
            {label} <span className={`font-mono text-[12.5px] ${tone}`}>{f.sha}</span>
          </span>
        ))}
        <span className="text-ink-2">{same ? 'Identical before and after: the change existed only inside the transaction.' : 'The graph differs after rollback.'}</span>
      </p>
      </div>
    </details>
  );
}
