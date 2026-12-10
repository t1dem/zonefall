import { useEffect, useState } from 'react';
import { href, useRoute, type View } from './route';
import { Check } from './views/Check';
import { WhatIf } from './views/WhatIf';
import { Findings } from './views/Findings';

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

  return (
    <div className="flex min-h-dvh flex-col">
      <header className="sticky top-0 z-20 border-b border-line bg-page/95 backdrop-blur-sm">
        <div className="mx-auto flex h-14 max-w-[1440px] items-center gap-3 px-4 sm:gap-8 sm:px-8">
          <a href={href('check', me)} className="flex items-center gap-2 text-base font-semibold tracking-tight">
            <img src="/favicon.svg" alt="" className="size-5" />
            Zonefall
          </a>
          <nav className="flex h-full text-[15px]" aria-label="Views">
            {TABS.map(([id, label]) => (
              <a
                key={id}
                href={id === 'check' ? href('check', me) : href(id)}
                aria-current={route.view === id ? 'page' : undefined}
                className={`-mb-px flex items-center border-b-2 px-2.5 font-medium sm:px-3 ${route.view === id ? 'border-ink text-ink' : 'border-transparent text-ink-3 hover:text-ink'}`}
              >
                {label}
              </a>
            ))}
          </nav>
        </div>
      </header>

      <main className="mx-auto w-full max-w-[1440px] flex-1 px-4 pt-6 pb-16 sm:px-8 sm:pt-8">
        {route.view === 'what-if' ? (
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
