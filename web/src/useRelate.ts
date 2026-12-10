import { useEffect, useState } from 'react';
import { relate, type Result } from './engine/client';
import type { Api } from './engine/worker';

/** Calls the worker when the arguments change. Keeps the last data while the next call runs. */
export function useRelate<M extends keyof Api>(method: M, ...args: Parameters<Api[M]>) {
  const [state, setState] = useState<{ data?: Result<M>; error?: string; loading: boolean }>({ loading: true });
  const key = JSON.stringify(args);
  useEffect(() => {
    let current = true;
    setState((s) => ({ ...s, loading: true }));
    relate(method, ...args).then(
      (data) => current && setState({ data, loading: false }),
      (err: Error) => current && setState({ error: err.message, loading: false }),
    );
    return () => {
      current = false;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [method, key]);
  return state;
}
