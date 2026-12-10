import type { ReactNode } from 'react';

const VERDICT: Record<string, [string, string]> = {
  OK: ['within the limit', 'text-ok'],
  EDGE: ['on the edge', 'text-edge'],
  PERMERROR: ['past the limit', 'text-fail'],
};

export function Verdict({ verdict }: { verdict: string }) {
  const [label, tone] = VERDICT[verdict] ?? [verdict, ''];
  return <span className={`text-sm font-medium ${tone}`}>{label}</span>;
}

export const fmt = (n: unknown) => Number(n).toLocaleString('en-US');

/** A section heading inside a panel. */
export function Heading({ children }: { children: ReactNode }) {
  return <h2 className="text-[13px] font-medium text-ink-3">{children}</h2>;
}

/** A sender path's lookups in the contract's words: "9 to 11", or "11" when both ends agree. */
export const range = (s: Record<string, unknown>) => (s.min_lookups === s.max_lookups ? `${s.max_lookups}` : `${s.min_lookups} to ${s.max_lookups}`);
