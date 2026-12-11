import { Fragment, type ReactNode } from 'react';

// The verdict column of queries/lookups.cypher. PERMERROR within 10 lookups means the tree reaches a missing name.
const VERDICT: Record<string, [string, string]> = {
  OK: ['within the limit', 'text-ok-ink'],
  EDGE: ['on the edge', 'text-edge-ink'],
  PERMERROR: ['past the limit', 'text-fail'],
  NO_SPF: ['no SPF record', 'text-ink-2'],
  NXDOMAIN: ['does not exist', 'text-ink-2'],
  ERROR: ['no usable answer', 'text-edge-ink'],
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

/** A section heading inside a panel. */
export function Heading({ children }: { children: ReactNode }) {
  return <h2 className="text-[15px] font-semibold text-ink">{children}</h2>;
}

/** A sender path's lookups in the contract's words: "9 to 11", or "11" when both ends agree. */
export const range = (s: Record<string, unknown>) => (s.min_lookups === s.max_lookups ? `${s.max_lookups}` : `${s.min_lookups} to ${s.max_lookups}`);

/** The disclosure arrow of a <details>; the caller rotates it when open (group-open:rotate-90). */
export function Chevron({ className = '' }: { className?: string }) {
  return (
    <svg viewBox="0 0 16 16" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden className={`shrink-0 transition-transform ${className}`}>
      <path d="m6 3.5 4.5 4.5L6 12.5" />
    </svg>
  );
}
