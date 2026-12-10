import { useEffect, useState, type ReactNode } from 'react';

// A record (the centre) and ten includes a check follows from it: [parent, angle in degrees, ring].
// Parent -1 is the record; rings 1 and 2 are the first and second level of includes.
const NODES: [number, number, 1 | 2][] = [
  [-1, 200, 1],
  [-1, 290, 1],
  [-1, 20, 1],
  [-1, 110, 1],
  [0, 182, 2],
  [0, 218, 2],
  [1, 290, 2],
  [2, 2, 2],
  [2, 38, 2],
  [3, 110, 2],
];
const RINGS = { 1: [74, 44], 2: [136, 72] };
const POINTS = NODES.map(([, deg, ring]) => {
  const [rx, ry] = RINGS[ring];
  const a = (deg * Math.PI) / 180;
  return [Math.cos(a) * rx!, Math.sin(a) * ry!] as const;
});
const STEP_MS = 150;
// Steps the finished graph stays on screen; it fades out over the last two, then the count starts again.
const HOLD = 6;
const CYCLE = NODES.length + HOLD;

/**
 * A real wait (Relate starting, DNS answering): the graph of a record grows one include at a time and
 * the centre counts the lookups, the way a check does. The text is there from the first frame.
 */
export function Counting({ children }: { children: ReactNode }) {
  const [step, setStep] = useState(0);
  useEffect(() => {
    if (matchMedia('(prefers-reduced-motion: reduce)').matches) return setStep(NODES.length);
    const timer = setInterval(() => setStep((s) => (s >= CYCLE ? 0 : s + 1)), STEP_MS);
    return () => clearInterval(timer);
  }, []);
  const shown = Math.min(step, NODES.length);
  const latest = step >= 1 && step <= NODES.length ? POINTS[step - 1]! : null;
  // Step 0 puts every node back while the graph is invisible, so nothing is seen shrinking.
  const still = step === 0 ? 'transition-none' : '';

  return (
    <div role="status" className="flex flex-col items-start gap-5">
      <svg viewBox="-160 -90 320 180" className="h-auto w-[320px] max-w-full overflow-visible" aria-hidden>
        <g className={`transition-opacity duration-300 ${step >= CYCLE - 1 ? 'opacity-0' : ''}`}>
          {NODES.map(([parent], i) => {
            const [x, y] = POINTS[i]!;
            const [px, py] = parent < 0 ? [0, 0] : POINTS[parent]!;
            return (
              <line
                key={i}
                x1={px}
                y1={py}
                x2={x}
                y2={y}
                pathLength={1}
                strokeDasharray="1"
                strokeDashoffset={i < shown ? 0 : 1}
                strokeWidth={1.5}
                strokeLinecap="round"
                className={`stroke-spent transition-[stroke-dashoffset] duration-200 ease-out ${still}`}
              />
            );
          })}
          {/* The include being read right now: the halo travels the chain the way a check does. */}
          <circle
            r={13}
            className={`fill-accent/15 transition-[translate,opacity] duration-200 ease-[cubic-bezier(0.2,0.8,0.2,1)] ${latest ? '' : 'opacity-0'} ${still}`}
            style={{ translate: latest ? `${latest[0]}px ${latest[1]}px` : '0 0' }}
          />
          {NODES.map(([, , ring], i) => (
            <circle
              key={i}
              cx={POINTS[i]![0]}
              cy={POINTS[i]![1]}
              r={ring === 1 ? 6.5 : 5}
              // The edge draws first, then its include pops in with a small overshoot.
              className={`origin-center transition-[scale,fill] delay-100 duration-500 ease-[cubic-bezier(0.34,1.56,0.64,1)] [transform-box:fill-box] ${i === shown - 1 && step <= NODES.length ? 'fill-accent' : 'fill-bar'} ${still}`}
              style={{ scale: i < shown ? 1 : 0 }}
            />
          ))}
        </g>
        <circle r={17} className="origin-center animate-ping fill-accent/25 [animation-duration:1.6s] [transform-box:fill-box] motion-reduce:hidden" />
        <circle r={17} className="fill-ink" />
        <text textAnchor="middle" dominantBaseline="central" className="fill-page text-[13px] font-semibold tabular-nums">
          {shown}
        </text>
      </svg>
      <p className="text-[15px] text-ink-3">{children}</p>
    </div>
  );
}
