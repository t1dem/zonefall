import { useEffect, useRef, useState } from 'react';
import { parseDomain } from '../domain';
import { href } from '../route';

const EXAMPLES = ['github.com', 'meesho.com', 'neo4j.com', 'who.int'];

/** The domain field: a valid name opens its check. Below it, a few names to try (or the problem with what was typed). */
export function DomainForm({ domain = '', examples = true, focus = false, className = '' }: { domain?: string; examples?: boolean; focus?: boolean; className?: string }) {
  const [input, setInput] = useState(domain);
  const [problem, setProblem] = useState<string | null>(null);
  useEffect(() => {
    setInput(domain);
    setProblem(null);
  }, [domain]);
  // Focused only where there is a pointer: on a phone it would open the keyboard over the page.
  const field = useRef<HTMLInputElement>(null);
  useEffect(() => {
    if (focus && matchMedia('(pointer: fine)').matches) field.current?.focus();
  }, [focus]);

  const submit = (event: React.FormEvent) => {
    event.preventDefault();
    const parsed = parseDomain(input);
    if ('error' in parsed) setProblem(parsed.error);
    else location.hash = href('check', parsed.name);
  };

  return (
    <form onSubmit={submit} className={className} noValidate>
      <label htmlFor="domain" className="sr-only">
        Domain to check
      </label>
      {/* One field with the button inside it: the domain and its action read as one thing. */}
      <div className="flex h-14 items-center gap-2 rounded-lg border border-line bg-page pr-1.5 pl-4 shadow-[0_1px_2px_oklch(0.2_0.015_260/0.05)] transition-[border-color,box-shadow] focus-within:border-accent focus-within:ring-3 focus-within:ring-accent/15 has-[[aria-invalid]]:border-fail">
        <svg viewBox="0 0 20 20" className="size-5 shrink-0 text-ink-3" fill="none" stroke="currentColor" strokeWidth="1.6" aria-hidden>
          <circle cx="9" cy="9" r="5.5" />
          <path d="m13 13 3.5 3.5" strokeLinecap="round" />
        </svg>
        <input
          ref={field}
          id="domain"
          value={input}
          onChange={(e) => (setInput(e.target.value), setProblem(null))}
          onFocus={(e) => e.target.select()}
          spellCheck={false}
          autoCapitalize="none"
          autoComplete="off"
          inputMode="url"
          maxLength={300}
          placeholder="example.com"
          aria-invalid={problem ? true : undefined}
          aria-describedby={problem ? 'domain-problem' : undefined}
          className="h-full min-w-0 flex-1 bg-transparent text-[17px] placeholder:text-ink-3 focus-visible:outline-none"
        />
        <button className="h-11 shrink-0 rounded-md bg-accent px-5 text-[15px] font-semibold text-page transition-colors hover:bg-accent/90 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-accent">Check</button>
      </div>
      {/* A problem with the name takes the place of the examples (or of an empty row), so nothing below moves. */}
      {problem ? (
        <p id="domain-problem" role="alert" className="mt-3 pl-4 text-[14px] text-fail">
          {problem}
        </p>
      ) : examples ? (
        <p className="mt-3 flex flex-wrap items-center gap-x-4 gap-y-1 pl-4 text-[14px] text-ink-3">
          Try
          {EXAMPLES.filter((e) => e !== domain).map((e) => (
            <a key={e} href={href('check', e)} className="-my-2.5 py-2.5 font-medium text-ink-2 underline decoration-line underline-offset-4 transition-colors hover:text-accent hover:decoration-accent">
              {e}
            </a>
          ))}
        </p>
      ) : (
        <div className="mt-3 h-5" />
      )}
    </form>
  );
}
