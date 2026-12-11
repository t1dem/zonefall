import { useMemo } from 'react';
import { useRelate } from '../useRelate';
import { DomainForm } from '../ui/DomainForm';
import { Reel, type ReelSite } from '../ui/Reel';

export function Home() {
  const over = useRelate('run', 'over_limit');
  const edge = useRelate('run', 'on_edge');
  // Every top site past 10, each followed by one at 9 or 10 (both by rank), so the row alternates the two.
  const sites = useMemo(() => {
    if (!over.data || !edge.data) return [];
    const past = over.data.rows as unknown as ReelSite[];
    const near = (edge.data.rows as unknown as ReelSite[]).slice(0, past.length);
    return past.flatMap((site, i) => (near[i] ? [site, near[i]] : [site]));
  }, [over.data, edge.data]);

  return (
    <div className="flex min-h-[calc(100dvh-8.5rem)] flex-col items-center justify-center pb-10 sm:min-h-[calc(100dvh-9rem)] sm:pb-16">
      <h1 className="max-w-2xl text-center text-[30px] leading-tight font-semibold tracking-tight text-balance sm:text-5xl">Does your SPF record fit in 10 lookups?</h1>
      <p className="mt-4 max-w-lg text-center text-[16px] text-ink-2 text-pretty sm:text-[17px]">
        A receiver gives up after 10 DNS lookups. Type a domain and Relate, running in this tab, counts every include behind its record.
      </p>
      <DomainForm examples={false} focus className="mt-8 w-full max-w-xl" />
      {/* Edge to edge: the row runs past the page margins and fades out at the sides. */}
      <div className="mt-6 -mx-4 self-stretch sm:-mx-8 sm:mt-10">
        <p className="mb-3 text-center text-[14px] text-ink-3">Top sites already at or past the limit</p>
        <Reel sites={sites} />
      </div>
    </div>
  );
}
