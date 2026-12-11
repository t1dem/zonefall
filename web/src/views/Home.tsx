import { useEffect, useRef, useState } from 'react';
import { DomainForm } from '../ui/DomainForm';
import { href } from '../route';

const REPO = 'https://github.com/t1dem/zonefall';
const AGENT = `${REPO}/tree/main/agent`;
const FILM = 'https://youtu.be/2_bul5q5bGk';

/**
 * The front page in two parts: what Zonefall does, with the field to try it, and where it runs.
 * The glass is the film's, one plate per DNS lookup, rendered by zonefall-video/LightPlates.metal (mode 2)
 * on the exact colour it sits on, so no picture needs a frame.
 */
export function Home() {
  return (
    <div className="mx-auto max-w-[1200px]">
      <Hero />
      <Places />
    </div>
  );
}

const reduced = () => matchMedia('(prefers-reduced-motion: reduce)').matches;

function Hero() {
  return (
    <section className="flex flex-col items-center pt-2 text-center sm:pt-6">
      <h1 className="max-w-[17ch] text-[40px] leading-[1.02] font-semibold tracking-[-0.045em] text-balance sm:text-[60px] xl:text-[68px]">Test SPF changes before you publish them</h1>
      <p className="mt-5 max-w-[44rem] text-[17px] leading-relaxed text-ink-2 text-pretty sm:text-[19px]">
        SPF stops at 10 DNS lookups. Zonefall counts them for any domain in a Relate graph of the top 5,000 sites and shows which change makes the eleventh.
      </p>
      <DomainForm examples={false} focus className="mt-8 w-full max-w-[30rem] text-left" />
      {/* The film lives on YouTube, so the repo stays small. */}
      <a href={FILM} target="_blank" rel="noreferrer" className="group -mt-1 flex h-11 items-center gap-3 px-2 text-[15px] font-medium text-ink-2 transition-colors hover:text-ink">
        <span className="grid size-8 place-items-center rounded-full bg-ink text-page transition-transform duration-300 group-hover:scale-110">
          <svg viewBox="0 0 16 16" className="ml-0.5 size-3" fill="currentColor" aria-hidden>
            <path d="M4 2.5v11l9.5-5.5z" />
          </svg>
        </span>
        Watch the film <span className="text-ink-3 tabular-nums">1:23</span>
      </a>
      <Eleven />
    </section>
  );
}

/**
 * Ten blue plates stand still; once, half a second after the page opens, the eleventh grows in red at the
 * end of the row. With reduced motion, or where the browser will not play it, the finished row is a still.
 * The two words under it sit where the plates are in the render (x from 12% to 86% of the frame).
 */
function Eleven() {
  const video = useRef<HTMLVideoElement>(null);
  const [still, setStill] = useState(reduced);
  useEffect(() => {
    if (still) return;
    const timer = setTimeout(() => video.current?.play().catch(() => setStill(true)), 500);
    return () => clearTimeout(timer);
  }, [still]);

  const frame = 'size-full object-cover';
  return (
    <figure className="mt-6 w-full max-w-[820px] sm:mt-2">
      <div aria-hidden className="aspect-[2000/740]">
        {still ? <img src="/plates/eleven-end.jpg" alt="" className={frame} /> : <video ref={video} muted playsInline preload="auto" poster="/plates/eleven-start.jpg" src="/plates/eleven.mp4" className={frame} />}
      </div>
      <figcaption className="relative h-8 text-[13px] sm:text-[14px]">
        <span className="absolute -translate-x-1/2 whitespace-nowrap text-ink-3" style={{ left: '41.5%' }}>
          10 lookups allowed
        </span>
        <span className="absolute -translate-x-1/2 whitespace-nowrap font-medium text-fail" style={{ left: '80%' }}>
          The 11th fails
        </span>
      </figcaption>
    </figure>
  );
}

// Where Zonefall runs, as a mosaic: each tile a colour field with its own glass still, rendered on that same
// colour (`fill` is the render's background). The two agents with the blocking hook show the eleventh plate
// in red; Antigravity, which has no such hook, does not.
const PLACES: { name: string; text: string; art: string; fill: string; to: string; dark?: boolean; wide?: boolean }[] = [
  { name: 'Browser', text: 'Relate runs as WebAssembly in this tab. Any domain is read live over DNS over HTTPS.', art: 'browser', fill: '#dbe2f4', to: href('check', 'github.com'), wide: true },
  { name: 'Relate CLI', text: 'The same queries on the committed store, in a terminal.', art: 'cli', fill: '#16191e', to: `${REPO}#run-it`, dark: true },
  { name: 'Claude Code', text: 'An MCP server, a skill, and a hook that sends back any edit past 10.', art: 'claude', fill: '#e7cbb6', to: `${AGENT}#add-it-to-claude-code` },
  { name: 'Codex', text: 'The same server, skill and hook.', art: 'codex', fill: '#e2e5ea', to: `${AGENT}#add-it-to-codex` },
  { name: 'Antigravity', text: 'The MCP server and the skill.', art: 'agy', fill: '#d5e2d8', to: `${AGENT}#add-it-to-antigravity` },
];

function Places() {
  return (
    <section className="pt-24 pb-6 sm:pt-36">
      <h2 className="max-w-2xl text-[30px] leading-[1.05] font-semibold tracking-[-0.04em] text-balance sm:text-[44px]">Use it in the browser, the terminal or your agent</h2>
      <div className="mt-8 grid gap-3 sm:mt-12 sm:grid-cols-2 sm:gap-4 lg:grid-cols-3">
        {PLACES.map((p) => {
          const external = p.to.startsWith('http');
          return (
            <a
              key={p.name}
              href={p.to}
              {...(external ? { target: '_blank', rel: 'noreferrer' } : {})}
              style={{ background: p.fill }}
              className={`group flex flex-col overflow-hidden rounded-3xl transition-[filter] duration-300 hover:brightness-[1.03] ${p.dark ? 'text-page' : 'text-ink'} ${p.wide ? 'sm:col-span-2' : ''}`}
            >
              <div className="h-[200px] overflow-hidden sm:h-[240px]">
                <img
                  src={`/plates/tiles/${p.art}.jpg`}
                  alt=""
                  loading="lazy"
                  className={`size-full transition-transform duration-500 ease-out group-hover:scale-[1.04] ${p.wide ? 'object-contain sm:object-cover' : 'object-cover'}`}
                />
              </div>
              <div className="flex flex-1 items-end justify-between gap-4 px-6 pb-6 sm:px-7 sm:pb-7">
                <div>
                  <h3 className="text-[26px] leading-none font-semibold tracking-[-0.03em] sm:text-[30px]">{p.name}</h3>
                  <p className={`mt-3 max-w-[30rem] text-[15px] leading-relaxed sm:text-[16px] ${p.dark ? 'text-page/70' : 'text-ink/65'}`}>{p.text}</p>
                </div>
                <span aria-hidden className={`shrink-0 text-[20px] transition-transform duration-300 group-hover:translate-x-0.5 group-hover:-translate-y-0.5 ${p.dark ? 'text-page/70' : 'text-ink/50'}`}>
                  ↗
                </span>
              </div>
            </a>
          );
        })}
      </div>
      <p className="mt-16 text-center text-[13px] text-ink-3">
        Built for the Relate by Neo4j hackathon with Relate 1.6.0 ·{' '}
        <a href={REPO} target="_blank" rel="noreferrer" className="font-medium text-ink-2 transition-colors hover:text-accent">
          Source on GitHub
        </a>
      </p>
    </section>
  );
}
