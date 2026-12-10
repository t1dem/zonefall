import type { ReactNode } from 'react';

export function Card({ children, className = '' }: { children: ReactNode; className?: string }) {
  return <section className={`min-w-0 rounded-md bg-surface p-5 shadow-card sm:p-6 ${className}`}>{children}</section>;
}

const VERDICT: Record<string, string> = {
  OK: 'bg-ok-soft text-ok',
  EDGE: 'bg-edge-soft text-edge-ink',
  PERMERROR: 'bg-fail-soft text-fail',
};

export function Verdict({ verdict }: { verdict: string }) {
  return <span className={`rounded-sm px-2 py-0.5 text-xs font-semibold tracking-wide ${VERDICT[verdict]}`}>{verdict}</span>;
}

export const fmt = (n: unknown) => Number(n).toLocaleString('en-US');
