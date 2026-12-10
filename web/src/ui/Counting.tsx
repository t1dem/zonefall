import type { ReactNode } from 'react';
import { LIMIT } from './Meter';

// One hairline per record being read, as tall as the lookups it needs. The heights are a fixed
// made-up spread (most well within 10, a few past it), not data.
const TOP = LIMIT + 4;
const LINES = Array.from({ length: 112 }, (_, i) => {
  const n = ((i * 7919) % 97) / 97;
  return n > 0.92 ? 11 + (Math.round(n * 30) % 3) : 2 + Math.round(n * 8);
});
// One pass of the scan, in seconds; the cursor and every line's flash share it.
const SWEEP = 2.6;

/**
 * A real wait (Relate starting, DNS answering): a scan runs across thin lines like a trace on an
 * instrument. Each line flashes to its full height as the scan passes, then settles back; the ones
 * past 10 flash red above the line. The text is there from the first frame.
 */
export function Counting({ children }: { children: ReactNode }) {
  return (
    <div role="status" className="max-w-2xl space-y-4">
      <div className="relative flex h-32 items-end justify-between overflow-hidden" aria-hidden>
        {LINES.map((lookups, i) => (
          <span
            key={i}
            className={`scan w-px ${lookups > LIMIT ? 'scan-past' : ''}`}
            // A negative delay puts each line at the phase the cursor gives it, from the first frame.
            style={{ height: `${(lookups / TOP) * 100}%`, animationDelay: `${((i / (LINES.length - 1)) - 1) * SWEEP}s` }}
          />
        ))}
        <div className="absolute inset-x-0 h-px bg-fail" style={{ bottom: `${(LIMIT / TOP) * 100}%` }}>
          <span className="absolute right-0 bottom-1.5 bg-page pl-1.5 font-mono text-[12px] text-fail">10 lookups</span>
        </div>
        <div className="sweep pointer-events-none absolute inset-0">
          <span className="absolute inset-y-0 right-full w-24 bg-linear-to-r from-transparent to-accent/10" />
          <span className="absolute inset-y-0 left-0 w-px bg-accent" />
        </div>
      </div>
      <p className="text-[15px] text-ink-3">{children}</p>
    </div>
  );
}
