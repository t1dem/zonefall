import { useEffect, useMemo, useRef, useState } from 'react';
import type { Site } from '../engine/client';
import { LIMIT } from './Meter';
import { fmt } from './bits';

/**
 * Every site that depends on a record, one column each, as tall as the lookups it needs read
 * to the end. Sorted from fewest lookups to most, so 1,131 columns read as one staircase and the
 * sites that cross the line sit together in one block instead of a barcode. Columns start at their height before the change and
 * grow to their height inside it; the ones past the line, or returning permerror, turn red.
 * One SVG with a column unit of 1, stretched to the width: legible for 60 sites and for 1,131.
 */
// onPick runs after a click or tap only, not after arrow keys: it may scroll the page to the site.
export function Skyline({ sites: given, selected, onSelect, onPick }: { sites: Site[]; selected: string | null; onSelect: (seed: string) => void; onPick: () => void }) {
  // Sorted by the count before the change, so no column moves while the heights animate.
  const sites = useMemo(() => [...given].sort((a, b) => a.before - b.before || a.after - b.after || a.rank - b.rank), [given]);
  const [applied, setApplied] = useState(false);
  const [hover, setHover] = useState<number | null>(null);
  const box = useRef<HTMLDivElement>(null);
  useEffect(() => {
    // Two frames, so the browser paints the "before" heights first and then transitions.
    let id = requestAnimationFrame(() => (id = requestAnimationFrame(() => setApplied(true))));
    return () => cancelAnimationFrame(id);
  }, []);

  const n = sites.length;
  // The chart is about the line at 10: a few sites far past it would squash everyone else, so columns
  // taller than CAP are cut at the top edge. The tooltip and the list still give their exact count.
  const top = Math.min(CAP, Math.max(LIMIT + 3, ...sites.map((s) => Math.max(s.before, s.after))) + 1);
  const pad = n <= 160 ? 0.16 : 0;
  const at = selected === null ? -1 : sites.findIndex((s) => s.seed === selected);
  const pointed = hover ?? (at >= 0 ? at : null);
  const indexAt = (clientX: number) => {
    const r = box.current!.getBoundingClientRect();
    return Math.min(n - 1, Math.max(0, Math.floor(((clientX - r.left) / r.width) * n)));
  };
  const move = (i: number) => onSelect(sites[Math.min(n - 1, Math.max(0, i))]!.seed);

  // Only crossing the line, or returning permerror, is coloured; sites that were past it before the
  // change are not the news, so they stay grey and dim. A missing include changes no height: the count stops mattering.
  const red = (s: Site) => applied && s.permerror;
  const fill = (s: Site) => (red(s) || (s.before <= LIMIT && (applied ? s.after : s.before) > LIMIT) ? 'fill-fail' : 'fill-spent');
  const outcome = (s: Site) => (s.permerror ? 'permerror' : `${s.after}`);
  const current = pointed === null ? null : sites[pointed]!;

  return (
    <div>
      <div
        ref={box}
        role="slider"
        tabIndex={0}
        aria-label="Sites that depend on this record, from fewest lookups to most"
        aria-valuemin={1}
        aria-valuemax={n}
        aria-valuenow={at + 1}
        aria-valuetext={at >= 0 ? `${sites[at]!.seed}, rank ${sites[at]!.rank}, ${sites[at]!.before} lookups to ${outcome(sites[at]!)}` : 'none selected'}
        className="relative mt-6 h-[168px] cursor-crosshair touch-pan-y select-none sm:h-[240px]"
        onPointerMove={(e) => setHover(indexAt(e.clientX))}
        onPointerLeave={() => setHover(null)}
        onClick={(e) => (move(indexAt(e.clientX)), onPick())}
        onKeyDown={(e) => {
          const step = { ArrowRight: 1, ArrowLeft: -1, ArrowUp: 1, ArrowDown: -1, PageUp: 10, PageDown: -10 }[e.key];
          if (step !== undefined) move((at < 0 ? -1 : at) + step * (e.shiftKey ? 10 : 1));
          else if (e.key === 'Home') move(0);
          else if (e.key === 'End') move(n - 1);
          else return;
          e.preventDefault();
        }}
      >
        <svg className="absolute inset-0 size-full" viewBox={`0 0 ${n} ${top}`} preserveAspectRatio="none" aria-hidden>
          {sites.map((s, i) => (
            <rect
              key={s.seed}
              className={`column ${fill(s)}`}
              // Dense skylines draw columns under a pixel wide; a screen-space stroke keeps red ones visible.
              stroke={pad === 0 && fill(s) === 'fill-fail' && (red(s) || s.before <= LIMIT) ? 'var(--color-fail)' : 'none'}
              strokeWidth={1.25}
              vectorEffect="non-scaling-stroke"
              x={i + pad}
              width={1 - 2 * pad}
              y={top - s.after}
              height={s.after}
              opacity={s.before > LIMIT && !red(s) ? 0.35 : 1}
              style={{
                transform: applied ? undefined : `scaleY(${s.before / Math.max(s.after, 0.01)})`,
                // transform, then fill and opacity once the column is near its new height (see .column)
                transitionDelay: delays(Math.round((i / n) * 500)),
              }}
            />
          ))}
        </svg>
        <div className="pointer-events-none absolute inset-x-0 h-0.5 bg-fail" style={{ bottom: `calc(${(LIMIT / top) * 100}% - 1px)` }}>
          <span className="absolute right-0 bottom-1.5 rounded bg-page px-1.5 text-[13px] font-semibold text-fail">10 lookups</span>
        </div>
        {pointed !== null && (
          <div className="pointer-events-none absolute inset-y-0 bg-accent/10" style={{ left: `${(pointed / n) * 100}%`, width: `max(${100 / n}%, 2px)` }} />
        )}
        {at >= 0 && <div className="pointer-events-none absolute -bottom-2.5 h-1 rounded-full bg-accent" style={{ left: `${(at / n) * 100}%`, width: `max(${100 / n}%, 3px)` }} />}
        {current && hover !== null && (
          <div
            className="pointer-events-none absolute top-0 z-10 -translate-x-1/2 rounded-md bg-ink px-2.5 py-1.5 text-[13px] whitespace-nowrap text-page shadow-lg"
            style={{ left: `clamp(90px, ${((pointed! + 0.5) / n) * 100}%, calc(100% - 90px))` }}
          >
            <span className="font-medium">{current.seed}</span>
            <span className="ml-2 opacity-60">#{fmt(current.rank)}</span>
            <span className="ml-2 tabular-nums">
              {current.before} → <span className={current.permerror || current.after > LIMIT ? 'font-semibold text-[oklch(0.75_0.16_27)]' : ''}>{outcome(current)}</span>
            </span>
          </div>
        )}
      </div>
      <div className="mt-4 flex justify-between text-[13px] tabular-nums text-ink-3">
        <span>Fewest lookups</span>
        <span>Most lookups</span>
      </div>
    </div>
  );
}

const CAP = LIMIT + 6;

const delays = (ms: number) => `${ms}ms, ${ms + 350}ms, ${ms + 350}ms`;
