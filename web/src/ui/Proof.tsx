import type { Result } from '../engine/client';
import { fmt } from './bits';

type Proof = Result<'impact'>['proof'];

/** What ran inside the Relate transaction, and fingerprints showing the rollback left the graph as it was. */
export function Proof({ proof, reads }: { proof: Proof; reads: [string, string][] }) {
  const { before, inside, after } = proof.fingerprints;
  const changed = Object.entries(proof.change).filter(([, n]) => n > 0);
  const step = 'grid gap-x-4 gap-y-0.5 py-1 sm:grid-cols-[5.5rem_minmax(0,1fr)_auto]';
  return (
    <div className="mt-8 border-t border-line pt-5 text-sm">
      <div className="flex flex-wrap items-baseline justify-between gap-2">
        <h2 className="font-medium">Ran as one Relate transaction, then rolled back</h2>
        <span className="text-xs tabular-nums text-ink-3">{proof.ms.toFixed(0)} ms from begin to rollback</span>
      </div>
      <ol className="mt-3 font-mono text-xs text-ink-2">
        <li className={step}>
          <span className="text-ink">begin()</span>
        </li>
        <li className={step}>
          <span className="text-ink">change</span>
          <code className="min-w-0 break-words whitespace-pre-wrap">{proof.cypher}</code>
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
      <p className="mt-3 flex flex-wrap items-baseline gap-x-2 gap-y-1 text-xs text-ink-3">
        <span>SHA-256 of the graph</span>
        {(
          [
            ['before', before, 'text-ink-2'],
            ['inside', inside, 'text-fail'],
            ['after', after, after.sha === before.sha ? 'text-ok' : 'text-fail'],
          ] as const
        ).map(([label, f, tone], i) => (
          <span key={label} title={`${fmt(f.domains)} records, ${fmt(f.edges)} edges`}>
            {i > 0 && '→ '}
            {label} <span className={`font-mono text-[12.5px] ${tone}`}>{f.sha}</span>
          </span>
        ))}
        <span className="text-ink-2">{after.sha === before.sha ? 'Identical before and after: the change existed only inside the transaction.' : 'The graph differs after rollback.'}</span>
      </p>
    </div>
  );
}
