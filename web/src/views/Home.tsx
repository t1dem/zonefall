import { DomainForm } from '../ui/DomainForm';
import { Reel } from '../ui/Reel';

export function Home() {
  return (
    <div className="flex min-h-[calc(100dvh-8.5rem)] flex-col items-center justify-center pb-10 sm:min-h-[calc(100dvh-9rem)] sm:pb-16">
      <h1 className="max-w-2xl text-center text-[30px] leading-tight font-semibold tracking-tight text-balance sm:text-5xl">Does your SPF record fit in 10 lookups?</h1>
      <p className="mt-4 max-w-lg text-center text-[16px] text-ink-2 text-pretty sm:text-[17px]">
        A receiver gives up after 10 DNS lookups. Type a domain and Relate, running in this tab, counts every include behind its record.
      </p>
      <DomainForm examples={false} focus className="mt-8 w-full max-w-xl" />
      {/* Edge to edge: the row runs past the page margins and fades out at the sides. */}
      <div className="mt-8 -mx-4 self-stretch sm:-mx-8 sm:mt-12">
        <Reel />
      </div>
    </div>
  );
}
