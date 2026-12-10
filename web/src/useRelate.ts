import { useEffect, useState } from 'react';
import { relate, type Result } from './engine/client';
import type { Api } from './engine/worker';

/** Calls the worker when the arguments change. Keeps the last data, not the last error, while the next call runs. */
export function useRelate<M extends keyof Api>(method: M, ...args: Parameters<Api[M]>) {
  const [state, setState] = useState<{ data?: Result<M>; error?: string; loading: boolean }>({ loading: true });
  const key = JSON.stringify(args);
  useEffect(() => {
    let current = true;
    setState((s) => ({ data: s.data, loading: true }));
    relate(method, ...args).then(
      (data) => current && setState({ data, loading: false }),
      (err: Error) => current && setState((s) => ({ data: s.data, error: err.message, loading: false })),
    );
    return () => {
      current = false;
    };
  }, [method, key]);
  return state;
}
