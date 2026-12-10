import { useEffect, useState } from 'react';
import { useRelate } from './useRelate';
import { href, useRoute, type View } from './route';
import { Check } from './views/Check';
import { WhatIf } from './views/WhatIf';
import { Findings } from './views/Findings';
import { fmt } from './ui/bits';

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
  useEffect(() => {
    scrollTo(0, 0);
  }, [route.view]);
  const info = useRelate('info');

  return (
    <div className="flex min-h-dvh flex-col">
      <header className="sticky top-0 z-20 border-b border-line bg-page">
        <div className="flex h-12 items-center gap-3 px-4 sm:gap-6 sm:px-6">
          <a href={href('check', me)} className="flex items-center gap-2 text-[15px] font-semibold tracking-tight">
            <img src="/favicon.svg" alt="" className="size-5" />
            Zonefall
          </a>
          <nav className="flex h-full text-sm" aria-label="Views">
            {TABS.map(([id, label]) => (
              <a
                key={id}
                href={id === 'check' ? href('check', me) : href(id)}
                aria-current={route.view === id ? 'page' : undefined}
                className={`flex items-center border-b-2 px-2.5 font-medium sm:px-3 ${route.view === id ? 'border-ink text-ink' : 'border-transparent text-ink-3 hover:text-ink'}`}
              >
                {label}
              </a>
            ))}
          </nav>
          <EngineLine info={info.data} error={info.error} className="ml-auto hidden text-right lg:block" />
        </div>
      </header>

      <main className="flex-1 px-4 pt-5 pb-12 sm:px-6 sm:pt-6">
        {route.view === 'what-if' ? (
          <WhatIf vendor={route.arg || '_spf.google.com'} params={route.params} me={me} />
        ) : route.view === 'findings' ? (
          <Findings />
        ) : (
          <Check domain={domain} add={route.params.get('add')} first={route.params.get('at') === 'first'} />
        )}
      </main>

      <footer className="border-t border-line px-4 py-4 sm:px-6 lg:hidden">
        <EngineLine info={info.data} error={info.error} />
      </footer>
    </div>
  );
}

type Info = ReturnType<typeof useRelate<'info'>>['data'];

function EngineLine({ info, error, className = '' }: { info: Info; error?: string; className?: string }) {
  const stats = info?.stats?.rows[0];
  return (
    <p className={`text-xs leading-relaxed text-ink-3 ${className}`} aria-live="polite">
      {error
        ? `Relate could not start: ${error}`
        : !info
          ? 'Starting Relate in this tab…'
          : `Relate ${info.version} in this tab · ` +
            (stats && info.snapshot
              ? `${fmt(stats.domains)} records from the top ${fmt(stats.seeds)} sites, crawled ${new Date(info.snapshot.generated).toLocaleDateString('en-GB', { day: 'numeric', month: 'short', year: 'numeric' })}, loaded in ${(info.snapshot.loadMs / 1000).toFixed(1)} s`
              : 'the snapshot is missing, so checks use live DNS only')}
    </p>
  );
}
