import type { ReactNode } from 'react';
import { LIMIT } from './Meter';

// The chart What if draws, in miniature: one column per site, as tall as the lookups its record needs.
// The heights are a fixed made-up spread (most sites well within 10, a few past it), not data.
const TOP = LIMIT + 4;
const COLUMNS = Array.from({ length: 72 }, (_, i) => {
  const n = ((i * 7919) % 97) / 97;
  return n > 0.9 ? 11 + Math.round(n * 30) % 3 : 3 + Math.round(n * 7);
});

/**
 * A real wait (Relate starting, DNS answering): a wave runs through the columns, and the tall ones turn
 * red as they cross the line at 10. The text is there from the first frame.
 */
export function Counting({ children }: { children: ReactNode }) {
  return (
    <div role="status" className="max-w-2xl space-y-4">
      <div className="relative flex h-32 items-end gap-[3px]" aria-hidden>
        {COLUMNS.map((lookups, i) => (
          <span
            key={i}
            className={`wave min-w-0 flex-1 rounded-t-[2px] bg-spent ${lookups > LIMIT ? 'wave-past' : ''}`}
            // Negative delays start every column mid-wave, so the first frame is already moving.
            style={{ height: `${(lookups / TOP) * 100}%`, animationDelay: `${-i * 55}ms` }}
          />
        ))}
        <div className="absolute inset-x-0 h-0.5 bg-fail" style={{ bottom: `calc(${(LIMIT / TOP) * 100}% - 1px)` }}>
          <span className="absolute right-0 bottom-1.5 rounded bg-page px-1.5 text-[13px] font-semibold text-fail">10 lookups</span>
        </div>
      </div>
      <p className="text-[15px] text-ink-3">{children}</p>
    </div>
  );
}
