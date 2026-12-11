import { useEffect, useLayoutEffect, useRef, useState } from 'react';
import { href, useRoute, type View } from './route';
import { Check } from './views/Check';
import { WhatIf } from './views/WhatIf';
import { Findings, prefetchFindings } from './views/Findings';
import { Home } from './views/Home';

const TABS: [View, string][] = [
  ['check', 'Check'],
  ['what-if', 'What if'],
  ['findings', 'Findings'],
];

export function App() {
  const route = useRoute();
  // The domain checked last: What if offers to add a record to it.
  const [me, setMe] = useState('github.com');
  const domain = route.view === 'check' && route.arg ? route.arg : me;
  useEffect(() => {
    setMe(domain);
  }, [domain]);
  // A new view opens at the top; back and forward return to where it was left. The place is kept in
  // the history entry, written once scrolling settles (Safari limits how often replaceState may run).
  useEffect(() => {
    scrollTo(0, (history.state as { y?: number } | null)?.y ?? 0);
  }, [route.view]);
  useEffect(() => {
    let timer = 0;
    const keep = () => {
      clearTimeout(timer);
      timer = window.setTimeout(() => history.replaceState({ ...(history.state as object | null), y: scrollY }, ''), 200);
    };
    addEventListener('scroll', keep, { passive: true });
    return () => (clearTimeout(timer), removeEventListener('scroll', keep));
  }, []);
  // Findings opens without a wait: its queries run once the first view has had its turn.
  useEffect(() => {
    const timer = setTimeout(prefetchFindings, 1500);
    return () => clearTimeout(timer);
  }, []);

  return (
    <div className="flex min-h-dvh flex-col">
      <Header view={route.view} me={me} />

      <main className="mx-auto w-full max-w-[1440px] flex-1 px-4 pt-6 pb-16 sm:px-8 sm:pt-8">
        {route.view === 'home' ? (
          <Home />
        ) : route.view === 'what-if' ? (
          <WhatIf vendor={route.arg || '_spf.google.com'} params={route.params} me={me} />
        ) : route.view === 'findings' ? (
          <Findings />
        ) : (
          <Check domain={domain} add={route.params.get('add')} first={route.params.get('at') === 'first'} />
        )}
      </main>
    </div>
  );
}

/** Logo and the three views. Flat at the top of the page; once the page scrolls under it, the content fades out below it instead of meeting a line. */
function Header({ view, me }: { view: View; me: string }) {
  const [scrolled, setScrolled] = useState(false);
  useEffect(() => {
    const update = () => setScrolled(scrollY > 4);
    update();
    addEventListener('scroll', update, { passive: true });
    return () => removeEventListener('scroll', update);
  }, []);

  // One white pill slides to the current view instead of each tab switching its own background.
  const nav = useRef<HTMLElement>(null);
  const [pill, setPill] = useState<{ x: number; width: number } | null>(null);
  useLayoutEffect(() => {
    const el = nav.current!;
    const place = () => {
      // The home page is none of the views: no tab is lit.
      const tab = el.querySelector<HTMLElement>('[aria-current=page]');
      setPill(tab && { x: tab.offsetLeft, width: tab.offsetWidth });
    };
    place();
    // The tabs change width when the web font arrives.
    const observer = new ResizeObserver(place);
    observer.observe(el);
    return () => observer.disconnect();
  }, [view]);

  return (
    <header
      className={`sticky top-0 z-20 bg-page after:pointer-events-none after:absolute after:inset-x-0 after:top-full after:h-6 after:bg-linear-to-b after:from-page after:from-30% after:to-transparent after:transition-opacity after:duration-300 ${scrolled ? 'after:opacity-100' : 'after:opacity-0'}`}
    >
      <div className="mx-auto flex h-12 max-w-[1440px] items-center justify-between gap-3 px-4 sm:grid sm:grid-cols-[1fr_auto_1fr] sm:px-8">
        <a href="#/" className="tap flex items-center gap-2 justify-self-start text-[16px] font-semibold tracking-tight">
          <img src="/favicon.svg" alt="" className="size-[22px]" />
          <span className="max-[359px]:sr-only">Zonefall</span>
        </a>
        <nav ref={nav} aria-label="Views" className="relative flex rounded-lg bg-sunk p-0.5 text-[13px] sm:text-[14px]">
          {pill && (
            <span
              aria-hidden
              className="absolute inset-y-0.5 left-0 rounded-md bg-page shadow-[0_1px_3px_oklch(0.2_0.015_260/0.12)] transition-[translate,width] duration-300 ease-[cubic-bezier(0.2,0.8,0.2,1)] motion-reduce:transition-none"
              style={{ translate: `${pill.x}px 0`, width: pill.width }}
            />
          )}
          {TABS.map(([id, label]) => (
            <a
              key={id}
              href={id === 'check' ? href('check', me) : href(id)}
              aria-current={view === id ? 'page' : undefined}
              className={`relative flex h-8 items-center after:absolute after:inset-x-0 after:-inset-y-1.5 rounded-md px-3.5 font-medium whitespace-nowrap transition-colors sm:px-4 ${view === id ? 'text-ink' : 'text-ink-3 hover:text-ink'}`}
            >
              {label}
            </a>
          ))}
        </nav>
      </div>
    </header>
  );
}
