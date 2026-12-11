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

// A worker that cannot start (a blocked script, an old browser) fails every call instead of hanging it.
worker.onerror = () => {
  for (const call of pending.values()) call.reject(new Error('The Relate worker could not start in this browser.'));
  pending.clear();
};

export type Result<M extends keyof Api> = Awaited<ReturnType<Api[M]>>;

const answers = new Map<string, unknown>();

/** The last answer to this call, if it was made before: a view shows it at once while the call runs again. */
export const lastAnswer = <M extends keyof Api>(method: M, ...args: Parameters<Api[M]>) => answers.get(JSON.stringify([method, args])) as Result<M> | undefined;

/** Calls a function of the worker's api. */
export function relate<M extends keyof Api>(method: M, ...args: Parameters<Api[M]>): Promise<Result<M>> {
  const id = nextId++;
  worker.postMessage({ id, method, args });
  return new Promise<Result<M>>((resolve, reject) => pending.set(id, { resolve: resolve as (value: unknown) => void, reject })).then((value) => {
    answers.set(JSON.stringify([method, args]), value);
    return value;
  });
}

export type { Run, Row, Site, Impact, PlanStep } from './worker';
