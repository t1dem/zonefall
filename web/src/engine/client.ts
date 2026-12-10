import type { Api } from './worker';

const worker = new Worker(new URL('./worker.ts', import.meta.url), { type: 'module' });
const pending = new Map<number, { resolve: (value: unknown) => void; reject: (error: Error) => void }>();
let nextId = 0;

worker.onmessage = (event: MessageEvent<{ id: number; value?: unknown; error?: string }>) => {
  const { id, value, error } = event.data;
  const call = pending.get(id)!;
  pending.delete(id);
  if (error === undefined) call.resolve(value);
  else call.reject(new Error(error));
};

export type Result<M extends keyof Api> = Awaited<ReturnType<Api[M]>>;

/** Calls a function of the worker's api. */
export function relate<M extends keyof Api>(method: M, ...args: Parameters<Api[M]>): Promise<Result<M>> {
  const id = nextId++;
  worker.postMessage({ id, method, args });
  return new Promise((resolve, reject) => pending.set(id, { resolve: resolve as (value: unknown) => void, reject }));
}

export type { Run, Row } from './worker';
