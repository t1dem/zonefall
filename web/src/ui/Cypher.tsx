import type { PlanStep, Run } from '../engine/client';
import { fmt } from './bits';

/** The named queries behind a panel, exactly as Relate ran them, with the plan it chose. */
export function Cypher({ runs, note }: { runs: Run[]; note?: string }) {
  return (
    <details className="group mt-4 text-[13px] text-ink-3">
      <summary className="tap inline-flex max-w-full cursor-pointer list-none items-center gap-1.5 select-none hover:text-ink">
        <span className="shrink-0 transition-transform group-open:rotate-90">›</span>
        <span className="truncate">Cypher: {[...new Set(runs.map((r) => r.query))].join(', ')}</span>
      </summary>
      {note && <p className="mt-3 text-ink-2">{note}</p>}
      {runs.map((r, i) => (
        <div key={i} className="mt-3">
          <div className="flex flex-wrap gap-x-3 font-mono text-ink-2">
            <span className="text-ink">queries/{r.query}.cypher</span>
            {Object.keys(r.params).length > 0 && <span className="[overflow-wrap:anywhere]">{JSON.stringify(r.params)}</span>}
            <span>
              {r.rows.length} row{r.rows.length === 1 ? '' : 's'} · {r.ms.toFixed(1)} ms
            </span>
          </div>
          <pre className="mt-2 overflow-x-auto rounded-md bg-sunk p-3.5 font-mono text-[12.5px] leading-relaxed text-ink">{r.cypher}</pre>
          {r.plan.length > 0 && <Plan steps={r.plan} />}
        </div>
      ))}
    </details>
  );
}

/** The operator tree from PROFILE: actual rows per operator, Relate's estimate where an operator ran fused into its parent. */
function Plan({ steps }: { steps: PlanStep[] }) {
  return (
    <div className="mt-2 rounded-md border border-line px-3.5 py-2.5">
      <p className="text-ink-3">Plan Relate ran (PROFILE), rows out of each operator</p>
      <ol className="mt-1.5 font-mono text-[12.5px] leading-relaxed">
        {steps.map((s, i) => (
          // Details go on their own line under the operator: beside it they wrapped a letter per line in the narrow sidebar.
          <li key={i} className="grid min-w-0 grid-cols-[minmax(0,1fr)_auto] gap-x-3 py-0.5" style={{ paddingLeft: s.depth * 14 }}>
            <span className={`truncate ${s.actual ? 'text-ink' : 'text-ink-3'}`}>{s.operator}</span>
            <span className="tabular-nums text-ink-2">{s.rows === null ? '' : s.actual ? fmt(s.rows) : `est. ${fmt(s.rows)}`}</span>
            {s.details && <span className="col-span-2 text-ink-3 [overflow-wrap:anywhere]">{s.details}</span>}
          </li>
        ))}
      </ol>
    </div>
  );
}
