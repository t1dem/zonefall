import { useEffect, useRef, useState } from 'react';
import { href } from '../route';
import { LIMIT, toneOf } from './Meter';
import sites from '../reel.json';

type Site = (typeof sites)[number];

const CARD = 220; // px per card: its width and the gap after it
const SPEED = 28; // px per second

/**
 * Top sites at or past the limit drift past on their own; a card opens that site's check. The list is
 * built ahead (scripts/reel.mjs), so the row is there on the first frame. The row is drawn twice side by
 * side and moves by one copy's width, so the loop has no seam. It stops under the pointer, and with
 * reduced motion it stands still and scrolls by hand instead.
 */
export function Reel() {
  const cards = (copy: number) => sites.map((s) => <Card key={`${copy}-${s.seed}`} site={s} copy={copy} />);
  return (
    <div className="group overflow-hidden py-1 [mask-image:linear-gradient(to_right,transparent,black_10%,black_90%,transparent)] motion-reduce:overflow-x-auto">
      <div style={{ animationDuration: `${(sites.length * CARD) / SPEED}s` }} className="reel flex w-max group-hover:[animation-play-state:paused]">
        <div className="flex" aria-label="Top sites at or past the limit">
          {cards(0)}
        </div>
        <div className="flex motion-reduce:hidden">{cards(1)}</div>
      </div>
    </div>
  );
}

function Card({ site: s, copy }: { site: Site; copy: number }) {
  // The lookups light up the first time the card drifts into view.
  const ref = useRef<HTMLAnchorElement>(null);
  const [seen, setSeen] = useState(false);
  useEffect(() => {
    const observer = new IntersectionObserver(([entry]) => entry?.isIntersecting && (setSeen(true), observer.disconnect()), { threshold: 0.6 });
    observer.observe(ref.current!);
    return () => observer.disconnect();
  }, []);

  return (
    <a
      ref={ref}
      href={href('check', s.seed)}
      tabIndex={copy ? -1 : undefined}
      aria-hidden={copy ? true : undefined}
      style={{ width: CARD - 12 }}
      className="mr-3 flex shrink-0 flex-col rounded-xl border border-line bg-page p-4 shadow-[0_1px_2px_oklch(0.2_0.015_260/0.05)] transition-[border-color,box-shadow] hover:border-ink-3 hover:shadow-[0_4px_14px_oklch(0.2_0.015_260/0.08)]"
    >
      <span className="flex items-center gap-2">
        {s.icon ? (
          <img src={`/favicons/${s.seed}.png`} alt="" width={18} height={18} className="size-[18px] shrink-0 rounded-[4px]" />
        ) : (
          <span className="grid size-[18px] shrink-0 place-items-center rounded-[4px] bg-sunk text-[11px] font-semibold text-ink-2 uppercase">{s.seed[0]}</span>
        )}
        <span className="min-w-0 flex-1 truncate text-[15px] font-medium text-ink">{s.seed}</span>
        <span className="shrink-0 text-[12px] tabular-nums text-ink-3">#{s.rank}</span>
      </span>
      <span className="mt-3 flex items-baseline gap-1.5">
        <span className={`text-[28px] leading-none font-semibold tracking-tight tabular-nums ${toneOf(s.lookups)}`}>{s.lookups}</span>
        <span className="text-[13px] text-ink-3">of {LIMIT} lookups</span>
      </span>
      <Pips lookups={s.lookups} seen={seen} />
    </a>
  );
}

/** One pip per lookup: the ten allowed ones, a line at the limit, then whatever is past it. They light up one after another once seen. */
function Pips({ lookups, seen }: { lookups: number; seen: boolean }) {
  return (
    <span aria-hidden className={`mt-3 flex items-center gap-[3px] ${toneOf(lookups)}`}>
      {Array.from({ length: Math.max(lookups, LIMIT) }, (_, i) => (
        <span key={i} className="contents">
          {i === LIMIT && <span className="mx-px h-3.5 w-0.5 shrink-0 rounded-full bg-ink" />}
          <span className={`h-1.5 min-w-0 flex-1 overflow-hidden rounded-full bg-sunk ${i >= LIMIT ? 'opacity-50' : ''}`}>
            {i < lookups && <span style={{ animationDelay: `${i * 35}ms` }} className={`block h-full origin-left rounded-full bg-current ${seen ? 'pip' : 'scale-x-0'}`} />}
          </span>
        </span>
      ))}
    </span>
  );
}
