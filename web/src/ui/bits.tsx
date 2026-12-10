import { Fragment, type ReactNode } from 'react';

// The verdict column of queries/lookups.cypher. PERMERROR within 10 lookups means the tree reaches a missing name.
const VERDICT: Record<string, [string, string]> = {
  OK: ['within the limit', 'text-ok'],
  EDGE: ['on the edge', 'text-edge'],
  PERMERROR: ['past the limit', 'text-fail'],
  NO_SPF: ['no SPF record', 'text-ink-2'],
  NXDOMAIN: ['does not exist', 'text-ink-2'],
  ERROR: ['no usable answer', 'text-edge'],
  MACRO: ['macro, read per message', 'text-ink-2'],
};

export function Verdict({ verdict, lookups }: { verdict: string; lookups: number }) {
  const [label, tone] = verdict === 'PERMERROR' && lookups <= 10 ? ['returns permerror', 'text-fail'] : (VERDICT[verdict] ?? [verdict, '']);
  return <span className={`text-[15px] font-semibold ${tone}`}>{label}</span>;
}

/** A DNS name that wraps after a dot, not in the middle of a label. */
export function Name({ name }: { name: string }) {
  const labels = name.split('.');
  return labels.map((label, i) => (
    <Fragment key={i}>
      {label}
      {i < labels.length - 1 && <>.<wbr /></>}
    </Fragment>
  ));
}

export const fmt = (n: unknown) => Number(n).toLocaleString('en-US');

/** A real wait (Relate starting, DNS answering): the ten lookup cells light up in turn, the way a check counts them. */
export function Counting({ children }: { children: ReactNode }) {
  return (
    <div role="status" className="space-y-3">
      <div className="flex h-3 w-48 gap-[3px]" aria-hidden>
        {Array.from({ length: 10 }, (_, i) => (
          <span key={i} className="counting min-w-0 flex-1 rounded-full bg-bar" style={{ animationDelay: `${i * 70}ms` }} />
        ))}
      </div>
      <p className="text-[15px] text-ink-3">{children}</p>
    </div>
  );
}

/** A section heading inside a panel. */
export function Heading({ children }: { children: ReactNode }) {
  return <h2 className="text-[15px] font-semibold text-ink">{children}</h2>;
}

/** A sender path's lookups in the contract's words: "9 to 11", or "11" when both ends agree. */
export const range = (s: Record<string, unknown>) => (s.min_lookups === s.max_lookups ? `${s.max_lookups}` : `${s.min_lookups} to ${s.max_lookups}`);
