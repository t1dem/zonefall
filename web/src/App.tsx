import { useEffect, useState } from 'react';
import { useRelate } from './useRelate';
import { Check } from './views/Check';
import { WhatIf } from './views/WhatIf';
import { Findings } from './views/Findings';

const TABS = [
  ['check', 'Check'],
  ['what-if', 'What if'],
  ['findings', 'Findings'],
] as const;

function useRoute() {
  const [hash, setHash] = useState(location.hash);
  useEffect(() => {
    const update = () => setHash(location.hash);
    addEventListener('hashchange', update);
    return () => removeEventListener('hashchange', update);
  }, []);
  const [view = 'check', ...rest] = hash.replace(/^#\/?/, '').split('/');
  return { view: view || 'check', arg: decodeURIComponent(rest.join('/')) };
}

export function App() {
  const { view, arg } = useRoute();
  const [me, setMe] = useState('github.com');
  const domain = view === 'check' && arg ? arg : me;
  useEffect(() => setMe(domain), [domain]);
  useEffect(() => {
    scrollTo(0, 0);
  }, [view]);
  const info = useRelate('info');

  return (
    <div className="min-h-dvh">
      <header className="sticky top-0 z-20 border-b border-line bg-page/90 backdrop-blur">
        <div className="mx-auto flex h-14 max-w-[1320px] items-center gap-4 px-4 sm:gap-8 sm:px-6">
          <a href="#/" className="flex items-center gap-2 font-semibold tracking-tight">
            <img src="/favicon.svg" alt="" className="size-6" />
            Zonefall
          </a>
          <nav className="flex gap-1 text-sm">
            {TABS.map(([id, label]) => (
              <a
                key={id}
                href={id === 'check' ? `#/check/${me}` : `#/${id}`}
                className={`rounded-sm px-2.5 py-1.5 font-medium sm:px-3 ${view === id ? 'bg-ink text-page' : 'text-ink-2 hover:bg-sunk hover:text-ink'}`}
              >
                {label}
              </a>
            ))}
          </nav>
          <EngineLine info={info.data} className="ml-auto hidden text-right lg:block" />
        </div>
      </header>

      <main className="mx-auto max-w-[1320px] px-4 pt-6 pb-16 sm:px-6 sm:pt-8">
        {view === 'what-if' ? <WhatIf vendor={arg || '_spf.google.com'} me={me} /> : view === 'findings' ? <Findings /> : <Check domain={domain} />}
      </main>

      <footer className="mx-auto max-w-[1320px] px-4 pb-10 sm:px-6 lg:hidden">
        <EngineLine info={info.data} />
      </footer>
    </div>
  );
}

type Info = ReturnType<typeof useRelate<'info'>>['data'];

function EngineLine({ info, className = '' }: { info: Info; className?: string }) {
  const stats = info?.stats?.rows[0];
  return (
    <p className={`text-xs leading-relaxed text-ink-3 ${className}`}>
      {!info
        ? 'Starting Relate in this tab…'
        : `Relate ${info.version} running in this tab` +
          (stats && info.snapshot
            ? ` · ${Number(stats.domains).toLocaleString('en-US')} records from the top ${Number(stats.seeds).toLocaleString('en-US')} sites, crawled ${new Date(info.snapshot.generated).toLocaleDateString('en-GB', { day: 'numeric', month: 'short', year: 'numeric' })}, loaded in ${(info.snapshot.loadMs / 1000).toFixed(1)} s`
            : ' · no snapshot loaded, checks use live DNS')}
    </p>
  );
}
