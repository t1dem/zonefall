import { useMemo } from 'react';
import { useRelate } from '../useRelate';
import { DomainForm } from '../ui/DomainForm';
import { Reel, type ReelSite } from '../ui/Reel';

export function Home() {
  const over = useRelate('run', 'over_limit');
  const edge = useRelate('run', 'on_edge');
  // Every top site past 10 and as many at 9 or 10, mixed by rank, so the reel shows both.
  const sites = useMemo(() => {
    if (!over.data || !edge.data) return [];
    const past = over.data.rows as unknown as (ReelSite & { rank: number })[];
    const near = (edge.data.rows as unknown as (ReelSite & { rank: number })[]).slice(0, past.length);
    return [...past, ...near].sort((a, b) => a.rank - b.rank);
  }, [over.data, edge.data]);

  return (
    <div className="flex min-h-[calc(100dvh-8.5rem)] flex-col items-center justify-center pb-10 sm:min-h-[calc(100dvh-9rem)] sm:pb-16">
      <h1 className="max-w-2xl text-center text-[30px] leading-tight font-semibold tracking-tight text-balance sm:text-5xl">Does your SPF record fit in 10 lookups?</h1>
      <p className="mt-4 max-w-lg text-center text-[16px] text-ink-2 text-pretty sm:text-[17px]">
        A receiver gives up after 10 DNS lookups. Type a domain and Relate, running in this tab, counts every include behind its record.
      </p>
      <DomainForm examples={false} focus className="mt-8 w-full max-w-xl" />
      <div className="mt-4 w-full max-w-5xl sm:mt-8">
        <p className="mb-2 text-center text-[14px] text-ink-3">Or spin the top sites already at or past the limit</p>
        <Reel sites={sites} />
      </div>
    </div>
  );
}
