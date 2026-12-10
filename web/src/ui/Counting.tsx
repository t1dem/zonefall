import { useEffect, useState, type ReactNode } from 'react';
import { LIMIT } from './Meter';

// A 5×7 dot-matrix figure per digit, one string per row.
const GLYPHS: Record<string, string[]> = {
  '0': ['01110', '10001', '10011', '10101', '11001', '10001', '01110'],
  '1': ['00100', '01100', '00100', '00100', '00100', '00100', '01110'],
  '2': ['01110', '10001', '00001', '00010', '00100', '01000', '11111'],
  '3': ['11111', '00010', '00100', '00010', '00001', '10001', '01110'],
  '4': ['00010', '00110', '01010', '10010', '11111', '00010', '00010'],
  '5': ['11111', '10000', '11110', '00001', '00001', '10001', '01110'],
  '6': ['00110', '01000', '10000', '11110', '10001', '10001', '01110'],
  '7': ['11111', '00001', '00010', '00100', '01000', '01000', '01000'],
  '8': ['01110', '10001', '10001', '01110', '10001', '10001', '01110'],
  '9': ['01110', '10001', '10001', '01111', '00001', '00010', '01100'],
};
const PITCH = 5;
// Each tick is one lookup; the count runs past 10, holds red for a moment, and starts over.
const TICK = 520;
const CYCLE = LIMIT + 5;

// Isometric planes in the drawing's user space. The body's nearest top corner is at (150, 140);
// it is 150 wide along its front face, 90 deep along its side, 110 tall.
const FRONT = 'matrix(0.866 0.5 0 1 20.1 65)';
const SIDE = 'matrix(0.866 -0.5 0 1 150 140)';
const TOP = 'matrix(0.866 -0.5 -0.866 -0.5 150 140)';
// The plane of the card, parallel to the front, through the slot on the top.
const CARD = 'matrix(0.866 0.5 0 1 56.5 44)';

/**
 * A real wait (Relate starting, DNS answering), drawn as a thin-line machine that reads SPF records:
 * a record card drops into the slot on top, the display counts one more lookup, one more light comes on.
 * Past 10 the display and the lights turn red. The text is there from the first frame.
 */
export function Counting({ children }: { children: ReactNode }) {
  const [tick, setTick] = useState(0);
  useEffect(() => {
    if (matchMedia('(prefers-reduced-motion: reduce)').matches) return setTick(LIMIT);
    const id = setInterval(() => setTick((t) => (t + 1) % CYCLE), TICK);
    return () => clearInterval(id);
  }, []);
  const count = Math.min(tick, LIMIT + 1);
  const past = count > LIMIT;
  const lit = past ? 'fill-fail' : 'fill-ink';

  return (
    <div role="status" className="max-w-2xl">
      <svg viewBox="0 8 248 268" className="w-[200px] text-ink-2 sm:w-[232px]" fill="none" stroke="currentColor" strokeWidth={1.25} strokeLinejoin="round" aria-hidden>
        <g className="[&_*]:[vector-effect:non-scaling-stroke]">
          {/* The plinth: its two front faces and its top, which the body then stands on. */}
          <polygon points="6.2,175 150,258 150,268 6.2,185" className="fill-page" />
          <polygon points="150,258 241.8,205 241.8,215 150,268" className="fill-sunk" />
          <polygon points="150,258 6.2,175 98,122 241.8,205" className="fill-page" />

          <polygon points="20.1,65 150,140 150,250 20.1,175" className="fill-page" />
          <polygon points="150,140 227.9,95 227.9,205 150,250" className="fill-sunk" />
          <polygon points="150,140 20.1,65 98.1,20 227.9,95" className="fill-page" />

          <g transform={FRONT}>
            <rect x="14" y="12" width="122" height="54" rx="4" className="fill-sunk" />
            {[...String(count).padStart(2, '0')].map((digit, d) =>
              GLYPHS[digit]!.flatMap((row, r) =>
                [...row].map((on, c) => (
                  <circle key={`${d}${r}${c}`} cx={28 + d * 32 + c * PITCH} cy={21 + r * PITCH} r="1.5" stroke="none" className={on === '1' ? lit : 'fill-line'} />
                )),
              ),
            )}
            <text x="98" y="50" stroke="none" className={`font-mono text-[13px] ${past ? 'fill-fail' : 'fill-ink-3'}`}>
              /10
            </text>
            {Array.from({ length: LIMIT }, (_, i) => (
              <circle key={i} cx={21 + i * 12} cy="78" r="2.6" className={i < count ? lit : 'fill-page'} />
            ))}
            <rect x="14" y="94" width="58" height="7" rx="2" />
          </g>

          <g transform={SIDE}>
            {[24, 31, 38, 45, 52].map((y) => (
              <line key={y} x1="22" x2="68" y1={y} y2={y} />
            ))}
            <circle cx="45" cy="84" r="7" className="fill-page" />
            <line x1="45" y1="84" x2="45" y2="79" className={tick % 2 ? 'opacity-100' : 'opacity-40'} />
          </g>

          <g transform={TOP}>
            <rect x="39" y="38" width="6" height="74" rx="2" className="fill-sunk" />
          </g>

          <g transform={CARD}>
            <clipPath id="counting-slot">
              <rect x="30" y="-80" width="90" height="80" />
            </clipPath>
            <g clipPath="url(#counting-slot)">
              {/* Keyed by the count, so the card drops again on every lookup. */}
              <g key={tick} className={tick > 0 && !past ? 'feed' : 'opacity-0'} style={{ animationDuration: `${TICK}ms` }}>
                <rect x="44" y="-40" width="62" height="38" rx="2" className="fill-page" />
                <line x1="51" x2="86" y1="-31" y2="-31" />
                <line x1="51" x2="98" y1="-24" y2="-24" />
                <line x1="51" x2="76" y1="-17" y2="-17" />
              </g>
            </g>
          </g>
        </g>
      </svg>
      <p className="mt-4 text-[15px] text-ink-3">{children}</p>
    </div>
  );
}
