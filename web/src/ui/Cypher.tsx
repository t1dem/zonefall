import type { Run } from '../engine/client';

/** The named queries behind a panel, exactly as Relate ran them. */
export function Cypher({ runs, note }: { runs: Run[]; note?: string }) {
  return (
    <details className="group mt-4 border-t border-line pt-3 text-xs text-ink-3">
      <summary className="flex cursor-pointer list-none items-center gap-2 select-none hover:text-ink-2">
        <span className="font-mono">Cypher</span>
        <span className="truncate">{runs.map((r) => `${r.query}.cypher`).join(', ')}</span>
        <span className="ml-auto shrink-0 transition-transform group-open:rotate-90">›</span>
      </summary>
      {note && <p className="mt-3 text-ink-2">{note}</p>}
      {runs.map((r, i) => (
        <div key={i} className="mt-3">
          <div className="flex flex-wrap gap-x-3 font-mono text-ink-2">
            <span className="text-ink">queries/{r.query}.cypher</span>
            {Object.keys(r.params).length > 0 && <span>{JSON.stringify(r.params)}</span>}
            <span>
              {r.rows.length} row{r.rows.length === 1 ? '' : 's'} · {r.ms.toFixed(1)} ms
            </span>
          </div>
          <pre className="mt-1.5 overflow-x-auto rounded-sm bg-sunk p-3 font-mono text-[11.5px] leading-relaxed text-ink-2">{r.cypher}</pre>
        </div>
      ))}
    </details>
  );
}
