import type { PlanStep, Run } from '../engine/client';
import { fmt } from './bits';

/** The named queries behind a panel, exactly as Relate ran them, with the plan it chose. */
export function Cypher({ runs, note }: { runs: Run[]; note?: string }) {
  return (
    <details className="group mt-4 border-t border-line pt-3 text-xs text-ink-3">
      <summary className="flex cursor-pointer list-none items-center gap-2 select-none hover:text-ink-2">
        <span className="font-mono">Cypher</span>
        <span className="truncate">{[...new Set(runs.map((r) => `${r.query}.cypher`))].join(', ')}</span>
        <span className="ml-auto shrink-0 transition-transform group-open:rotate-90">›</span>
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
          <pre className="mt-1.5 overflow-x-auto rounded-sm bg-sunk p-3 font-mono text-[11.5px] leading-relaxed text-ink-2">{r.cypher}</pre>
          {r.plan.length > 0 && <Plan steps={r.plan} />}
        </div>
      ))}
    </details>
  );
}

/** The operator tree from PROFILE: actual rows per operator, Relate's estimate where an operator ran fused into its parent. */
function Plan({ steps }: { steps: PlanStep[] }) {
  return (
    <div className="mt-2 rounded-sm border border-line px-3 py-2">
      <p className="text-ink-3">Plan Relate ran (PROFILE), rows out of each operator</p>
      <ol className="mt-1.5 font-mono text-[11.5px] leading-relaxed">
        {steps.map((s, i) => (
          <li key={i} className="flex min-w-0 items-baseline gap-2" style={{ paddingLeft: s.depth * 14 }}>
            <span className={s.actual ? 'text-ink' : 'text-ink-3'}>{s.operator}</span>
            <span className="min-w-0 flex-1 text-ink-3 [overflow-wrap:anywhere]">{s.details}</span>
            <span className="shrink-0 tabular-nums text-ink-2">{s.rows === null ? '' : s.actual ? fmt(s.rows) : `est. ${fmt(s.rows)}`}</span>
          </li>
        ))}
      </ol>
    </div>
  );
}
