import { useEffect, useRef, useState } from 'react';
import type { Site } from '../engine/client';
import { LIMIT } from './Meter';
import { fmt } from './bits';

/**
 * Every site that depends on a record, one column each in rank order, as tall as the
 * lookups it needs read to the end. Columns start at their height before the change and
 * grow to their height inside it; the ones past the line, or returning permerror, turn red.
 * One SVG with a column unit of 1, stretched to the width: legible for 60 sites and for 1,131.
 */
export function Skyline({ sites, selected, onSelect }: { sites: Site[]; selected: string | null; onSelect: (seed: string) => void }) {
  const [applied, setApplied] = useState(false);
  const [hover, setHover] = useState<number | null>(null);
  const box = useRef<HTMLDivElement>(null);
  useEffect(() => {
    // Two frames, so the browser paints the "before" heights first and then transitions.
    let id = requestAnimationFrame(() => (id = requestAnimationFrame(() => setApplied(true))));
    return () => cancelAnimationFrame(id);
  }, []);

  const n = sites.length;
  const top = Math.max(LIMIT + 3, ...sites.map((s) => Math.max(s.before, s.after))) + 1;
  const pad = n <= 160 ? 0.16 : 0;
  const at = selected === null ? -1 : sites.findIndex((s) => s.seed === selected);
  const pointed = hover ?? (at >= 0 ? at : null);
  const indexAt = (clientX: number) => {
    const r = box.current!.getBoundingClientRect();
    return Math.min(n - 1, Math.max(0, Math.floor(((clientX - r.left) / r.width) * n)));
  };
  const move = (i: number) => onSelect(sites[Math.min(n - 1, Math.max(0, i))]!.seed);

  // Only being past the line, or returning permerror, is coloured; sites that were past it before the
  // change are not the news, so they stay dim. A missing include changes no height: the count stops mattering.
  const red = (s: Site) => applied && s.permerror;
  const fill = (s: Site) => (red(s) || (applied ? s.after : s.before) > LIMIT ? 'fill-fail' : 'fill-spent');
  const outcome = (s: Site) => (s.permerror ? 'permerror' : `${s.after}`);
  const current = pointed === null ? null : sites[pointed]!;

  return (
    <div>
      <div
        ref={box}
        role="slider"
        tabIndex={0}
        aria-label="Sites that depend on this record, in rank order"
        aria-valuemin={1}
        aria-valuemax={n}
        aria-valuenow={at + 1}
        aria-valuetext={at >= 0 ? `${sites[at]!.seed}, rank ${sites[at]!.rank}, ${sites[at]!.before} lookups to ${outcome(sites[at]!)}` : 'none selected'}
        className="relative h-[168px] cursor-crosshair touch-pan-y select-none sm:h-[240px]"
        onPointerMove={(e) => setHover(indexAt(e.clientX))}
        onPointerLeave={() => setHover(null)}
        onClick={(e) => move(indexAt(e.clientX))}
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
        {/* Page-coloured gaps every lookup turn each column into a stack of cells. */}
        <div
          className="pointer-events-none absolute inset-0 bg-bottom"
          style={{ backgroundImage: 'linear-gradient(to top, var(--color-page) 1px, transparent 1px)', backgroundSize: `100% ${100 / top}%` }}
        />
        <div className="pointer-events-none absolute inset-x-0 h-0.5 bg-fail" style={{ bottom: `calc(${(LIMIT / top) * 100}% - 1px)` }}>
          <span className="absolute -top-5 right-0 font-mono text-xs text-fail">10</span>
        </div>
        {pointed !== null && (
          <div className="pointer-events-none absolute inset-y-0 bg-ink/10" style={{ left: `${(pointed / n) * 100}%`, width: `max(${100 / n}%, 2px)` }} />
        )}
        {at >= 0 && <div className="pointer-events-none absolute -bottom-2 h-1 rounded-full bg-ink" style={{ left: `${(at / n) * 100}%`, width: `max(${100 / n}%, 3px)` }} />}
        {current && hover !== null && (
          <div
            className="pointer-events-none absolute top-0 z-10 -translate-x-1/2 rounded-sm border border-line bg-sunk px-2 py-1 text-xs whitespace-nowrap shadow-lg"
            style={{ left: `clamp(90px, ${((pointed! + 0.5) / n) * 100}%, calc(100% - 90px))` }}
          >
            <span className="font-mono text-ink">{current.seed}</span>
            <span className="ml-2 text-ink-3">#{fmt(current.rank)}</span>
            <span className="ml-2 tabular-nums text-ink-2">
              {current.before} → <span className={current.permerror || current.after > LIMIT ? 'text-fail' : ''}>{outcome(current)}</span>
            </span>
          </div>
        )}
      </div>
      <div className="mt-3 flex justify-between font-mono text-[11px] text-ink-3">
        <span>#{fmt(sites[0]?.rank)}</span>
        <span>#{fmt(sites.at(-1)?.rank)}</span>
      </div>
    </div>
  );
}

const delays = (ms: number) => `${ms}ms, ${ms + 350}ms, ${ms + 350}ms`;
