import { useEffect, useState } from 'react';
import { lastAnswer, relate, type Result } from './engine/client';
import type { Api } from './engine/worker';

// Most calls answer in a few milliseconds; flagging them as loading would only flash a dim frame or a placeholder.
const SLOW_MS = 150;

/** Calls the worker when the arguments change. Keeps the last data, not the last error, while the next call runs; `loading` turns on only for a slow call. */
export function useRelate<M extends keyof Api>(method: M, ...args: Parameters<Api[M]>) {
  // A call made before (on another view, or ahead of a visit) shows its last answer on the first frame.
  const [state, setState] = useState<{ data?: Result<M>; error?: string; loading: boolean }>(() => ({ data: lastAnswer(method, ...args), loading: false }));
  const key = JSON.stringify(args);
  useEffect(() => {
    let current = true;
    // An error belongs to the last arguments; there is nothing in it worth keeping on screen.
    setState((s) => (s.error ? { data: s.data, loading: true } : s));
    const slow = setTimeout(() => setState((s) => ({ data: s.data, loading: true })), SLOW_MS);
    relate(method, ...args).then(
      (data) => current && setState({ data, loading: false }),
      (err: Error) => current && setState((s) => ({ data: s.data, error: err.message, loading: false })),
    ).finally(() => clearTimeout(slow));
    return () => {
      current = false;
      clearTimeout(slow);
    };
  }, [method, key]);
  return state;
}
