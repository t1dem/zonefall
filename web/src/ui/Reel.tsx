import { useEffect, useRef, useState } from 'react';
import { href } from '../route';
import { toneOf } from './Meter';

export type ReelSite = { seed: string; lookups: number };

const SLOT = 172; // px per site: the tile and the gap after it
const GAP = 8;
const DRIFT = 22; // px per second while nobody spins
const SPIN_MS = 3200;

/**
 * Real top sites drift past; Spin runs the strip fast and stops it on one at random, under the marker,
 * then opens its check. The strip is drawn twice side by side, so moving it by its own width changes nothing.
 */
export function Reel({ sites }: { sites: ReelSite[] }) {
  const box = useRef<HTMLDivElement>(null);
  const strip = useRef<HTMLDivElement>(null);
  const x = useRef(0);
  const spin = useRef<{ from: number; to: number; start: number; site: number } | null>(null);
  const held = useRef(false);
  const [landed, setLanded] = useState<number | null>(null);
  const [spinning, setSpinning] = useState(false);
  const width = sites.length * SLOT;

  useEffect(() => {
    if (!width) return;
    const still = matchMedia('(prefers-reduced-motion: reduce)').matches;
    let last = performance.now();
    let frame = 0;
    let open = 0;
    const step = (now: number) => {
      const dt = Math.min(now - last, 64);
      last = now;
      const s = spin.current;
      if (s) {
        const t = still ? 1 : Math.min((now - s.start) / SPIN_MS, 1);
        x.current = s.from + (s.to - s.from) * (1 - (1 - t) ** 4);
        if (t === 1) {
          spin.current = null;
          setLanded(s.site);
          open = window.setTimeout(() => (location.hash = href('check', sites[s.site]!.seed)), 700);
        }
      } else if (!held.current && !still) x.current += (DRIFT * dt) / 1000;
      strip.current!.style.transform = `translate3d(${-(((x.current % width) + width) % width)}px,0,0)`;
      frame = requestAnimationFrame(step);
    };
    frame = requestAnimationFrame(step);
    return () => (cancelAnimationFrame(frame), clearTimeout(open));
  }, [sites, width]);

  const go = () => {
    if (spin.current || landed !== null) return;
    const center = box.current!.clientWidth / 2;
    // Lands 30 to 60 sites ahead of the one under the marker now: far enough to read as a spin.
    const target = Math.floor((x.current + center) / SLOT) + 30 + Math.floor(Math.random() * 30);
    held.current = true;
    setSpinning(true);
    spin.current = { from: x.current, to: target * SLOT + (SLOT - GAP) / 2 - center, start: performance.now(), site: target % sites.length };
  };

  const tiles = (copy: number) =>
    sites.map((s, i) => (
      <a
        key={`${copy}-${s.seed}`}
        href={href('check', s.seed)}
        tabIndex={-1}
        aria-hidden={copy ? true : undefined}
        style={{ width: SLOT - GAP, marginRight: GAP }}
        className={`flex shrink-0 flex-col rounded-lg border bg-page px-3 py-2 transition-[border-color,box-shadow] duration-300 ${landed === i ? 'border-accent ring-3 ring-accent/15' : 'border-line hover:border-ink-3'}`}
      >
        <span className="truncate text-[14px] font-medium text-ink">{s.seed}</span>
        <span className={`text-[13px] tabular-nums ${toneOf(s.lookups)}`}>{s.lookups} lookups</span>
      </a>
    ));

  return (
    <div className="w-full">
      <div
        ref={box}
        onPointerEnter={(e) => e.pointerType === 'mouse' && !spinning && (held.current = true)}
        onPointerLeave={() => !spinning && (held.current = false)}
        className="relative overflow-hidden py-2 [mask-image:linear-gradient(to_right,transparent,black_15%,black_85%,transparent)]"
      >
        <div ref={strip} className={`flex w-max transition-opacity duration-500 will-change-transform ${width ? 'opacity-100' : 'opacity-0'}`}>
          <div className="flex" aria-label="Top sites at or past the limit">
            {tiles(0)}
          </div>
          <div className="flex">{tiles(1)}</div>
        </div>
        {/* The marker: where Spin stops. */}
        <span aria-hidden className="absolute top-0 left-1/2 h-1.5 w-0.5 -translate-x-1/2 rounded-full bg-ink" />
        <span aria-hidden className="absolute bottom-0 left-1/2 h-1.5 w-0.5 -translate-x-1/2 rounded-full bg-ink" />
      </div>
      <div className="mt-5 flex justify-center">
        <button
          type="button"
          onClick={go}
          disabled={!width || spinning}
          className="h-11 rounded-md border border-line bg-page px-5 text-[15px] font-semibold text-ink transition-colors hover:border-ink-3 disabled:text-ink-3 disabled:hover:border-line"
        >
          {landed !== null ? `Opening ${sites[landed]!.seed}…` : 'Spin'}
        </button>
      </div>
    </div>
  );
}
