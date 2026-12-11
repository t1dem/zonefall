import { href } from '../route';
import { LIMIT, toneOf } from './Meter';

export type ReelSite = { seed: string; rank: number; lookups: number };

const CARD = 220; // px per card: its width and the gap after it
const SPEED = 28; // px per second

/**
 * Real top sites drift past on their own; a card opens that site's check. The row is drawn twice side by
 * side and moves by one copy's width, so the loop has no seam. It stops under the pointer, and with
 * reduced motion it stands still and scrolls by hand instead.
 */
export function Reel({ sites }: { sites: ReelSite[] }) {
  const cards = (copy: number) =>
    sites.map((s) => (
      <a
        key={`${copy}-${s.seed}`}
        href={href('check', s.seed)}
        tabIndex={copy ? -1 : undefined}
        aria-hidden={copy ? true : undefined}
        style={{ width: CARD - 12 }}
        className="mr-3 flex shrink-0 flex-col rounded-xl border border-line bg-page p-4 shadow-[0_1px_2px_oklch(0.2_0.015_260/0.05)] transition-[border-color,box-shadow] hover:border-ink-3 hover:shadow-[0_4px_14px_oklch(0.2_0.015_260/0.08)]"
      >
        <span className="flex items-baseline justify-between gap-2">
          <span className="truncate text-[15px] font-medium text-ink">{s.seed}</span>
          <span className="shrink-0 text-[12px] tabular-nums text-ink-3">#{s.rank}</span>
        </span>
        <span className="mt-3 flex items-baseline gap-1.5">
          <span className={`text-[28px] leading-none font-semibold tracking-tight tabular-nums ${toneOf(s.lookups)}`}>{s.lookups}</span>
          <span className="text-[13px] text-ink-3">of {LIMIT} lookups</span>
        </span>
        {/* The ten allowed lookups; past ten every one is spent. */}
        <span aria-hidden className={`mt-3 flex gap-[3px] ${toneOf(s.lookups)}`}>
          {Array.from({ length: LIMIT }, (_, i) => (
            <span key={i} className={`h-1.5 flex-1 rounded-full ${i < s.lookups ? 'bg-current' : 'bg-sunk'}`} />
          ))}
        </span>
      </a>
    ));

  // The row holds a card's height before the snapshot loads, so the page above does not shift when the cards arrive.
  return (
    <div className="group min-h-[126px] overflow-hidden py-1 [mask-image:linear-gradient(to_right,transparent,black_10%,black_90%,transparent)] motion-reduce:overflow-x-auto">
      <div
        style={{ animationDuration: `${(sites.length * CARD) / SPEED}s` }}
        className={`reel flex w-max transition-opacity duration-500 group-hover:[animation-play-state:paused] ${sites.length ? 'opacity-100' : 'opacity-0'}`}
      >
        <div className="flex" aria-label="Top sites at or past the limit">
          {cards(0)}
        </div>
        <div className="flex motion-reduce:hidden">{cards(1)}</div>
      </div>
    </div>
  );
}
