// Relate runs here, in memory, off the page thread. The page calls the functions
// in `api` through client.ts; each named query result travels back as a Run.
import type { RelateDb } from '@relate/relate-wasm';
import { parseDomain } from '../domain';
import { resolveTree, type DomainRow, type EdgeRow } from './spf';
import { FINGERPRINT, INCLUDED, KNOWN, NAMES, RECORD, LOAD_SNAPSHOT, MUTATIONS, SCHEMA, UNLINK, VERSION, WRITE_LIVE, type Scenario } from './writes';

const files = import.meta.glob<string>('../../../queries/*.cypher', { query: '?raw', import: 'default', eager: true });
const QUERIES = new Map(Object.entries(files).map(([path, text]) => [path.split('/').pop()!.replace('.cypher', ''), text.trim().replace(/;$/, '')]));

export type Row = Record<string, unknown>;
export type Params = Record<string, unknown>;
/** One operator of the plan Relate ran, depth-first. `rows` is actual when profiled, else Relate's estimate. */
export type PlanStep = { depth: number; operator: string; details: string; rows: number | null; actual: boolean };
export type Run = { query: string; cypher: string; params: Params; rows: Row[]; ms: number; plan: PlanStep[] };
/** A change to one record that many sites can depend on. */
export type Impact = Exclude<Scenario, 'add_vendor'>;
type PlanNode = { operator: string; details: string; estimated_rows: number | null; actual: { rows: number } | null; children: PlanNode[] };
type Envelope = { rows: Row[]; error: string | null; elapsed_ms: number; stats: Record<string, number>; plan: { root: PlanNode } | null };
type Snapshot = { generated: string; domains: DomainRow[]; includes: EdgeRow[] };

let db: RelateDb;
let snapshot: { generated: string; loadMs: number } | null = null;

const ready = (async () => {
  const snapshotResponse = fetch('/graph.json').catch(() => null); // in parallel with the engine download
  const relate = await import(/* @vite-ignore */ new URL('/relate/relate.js', self.location.origin).href);
  await relate.default();
  db = new relate.RelateDb();
  SCHEMA.forEach((s) => exec(s));
  // Without the snapshot the app still answers live checks; info() reports it missing.
  try {
    const res = await snapshotResponse;
    if (!res?.ok) return;
    const t0 = performance.now();
    const graph: Snapshot = await res.json();
    const params = { orgs: [...new Set(graph.domains.flatMap((d) => (d.org ? [d.org] : [])))], domains: graph.domains, edges: graph.includes };
    LOAD_SNAPSHOT.forEach((s) => exec(s, params));
    snapshot = { generated: graph.generated, loadMs: performance.now() - t0 };
  } catch {
    snapshot = null;
  }
})();

function exec(cypher: string, params: Params = {}, readOnly = false): Envelope {
  const envelope: Envelope = JSON.parse(db.execute(cypher, JSON.stringify(params), readOnly ? { readOnly } : undefined));
  if (envelope.error) throw new Error(envelope.error);
  return envelope;
}

const steps = (node: PlanNode, depth = 0): PlanStep[] => [
  { depth, operator: node.operator, details: node.details, rows: node.actual?.rows ?? node.estimated_rows, actual: node.actual != null },
  ...node.children.flatMap((child) => steps(child, depth + 1)),
];

/** A named query from ../queries, always read-only. PROFILE returns the same rows plus the plan Relate ran, for about a millisecond. */
function run(query: string, params: Params = {}): Run {
  const cypher = QUERIES.get(query);
  if (!cypher) throw new Error(`queries/${query}.cypher is missing`);
  const envelope = exec(`PROFILE ${cypher}`, params, true);
  return { query, cypher, params, rows: envelope.rows, ms: envelope.elapsed_ms, plan: envelope.plan ? steps(envelope.plan.root) : [] };
}

const known = (names: string[]) => new Set(exec(KNOWN, { names }).rows.map((r) => r.name as string));

/**
 * The fingerprint of the graph as committed, and results read from it. Only a live check
 * writes outside a rolled-back transaction, so `ensure` clears both when it writes.
 */
let committed: Fingerprint | null = null;
const impacts = new Map<string, ReturnType<typeof impactOf>>();
const runs = new Map<string, Run>();

/** Names whose live answer held more than one SPF record (status 'error' in the graph). */
const severalSpf = new Set<string>();
/** Names read from DNS in this tab, as opposed to the snapshot. */
const live = new Set<string>();

/** Puts a name that is not in the graph yet there, from live DNS. `fresh` asks again for a name the graph has. */
async function ensure(name: string, fresh = false) {
  if (!fresh && known([name]).has(name)) return null;
  const parsed = parseDomain(name);
  if ('error' in parsed) throw new Error(parsed.error);
  if (parsed.name !== name) throw new Error(`“${name.slice(0, 60)}” is not a domain name as DNS writes it; try ${parsed.name}.`);
  const t0 = performance.now();
  const tree = await resolveTree(name, (names) => {
    const inGraph = known(names);
    if (fresh) inGraph.delete(name);
    return inGraph;
  });
  committed = null;
  impacts.clear();
  runs.clear();
  if (fresh) {
    exec(UNLINK, { name });
    severalSpf.delete(name);
  }
  WRITE_LIVE.forEach((s) => exec(s, { domains: tree.rows, edges: tree.edges }));
  tree.several.forEach((n) => severalSpf.add(n));
  tree.rows.forEach((r) => live.add(r.name));
  return { names: tree.rows.length, unresolved: tree.unresolved, ms: performance.now() - t0 };
}

/** Everything a meter and a tree need for one domain. */
const site = (name: string) => ({ lookups: run('lookups', { name }), senders: run('senders', { name }), tree: run('tree', { name }) });

/** begin, change, read, roll back. Nothing may await between begin() and rollback(). */
function rolledBack<T>(scenario: Scenario, params: Params, read: () => T) {
  db.begin();
  try {
    return { change: exec(MUTATIONS[scenario], params).stats, value: read() };
  } finally {
    db.rollback();
  }
}

type Fingerprint = Awaited<ReturnType<typeof digest>>;
const fingerprint = () => digest(FINGERPRINT.flatMap((q) => exec(q).rows));

async function digest(rows: Row[]) {
  const bytes = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(JSON.stringify(rows)));
  const hex = [...new Uint8Array(bytes)].map((b) => b.toString(16).padStart(2, '0')).join('');
  return { domains: new Set(rows.map((r) => r.name)).size, edges: rows.filter((r) => r.rel).length, sha: hex.slice(0, 12) };
}

/** rolledBack, with fingerprints before, inside and after to show the change was real and is gone. */
async function transaction<T>(scenario: Scenario, params: Params, read: () => T) {
  // Nothing has written since the last rollback was fingerprinted, so that fingerprint is the graph now.
  const before = (committed ??= await fingerprint());
  let inside: Row[] = [];
  const t0 = performance.now();
  const { change, value } = rolledBack(scenario, params, () => {
    const value = read();
    inside = FINGERPRINT.flatMap((q) => exec(q).rows);
    return value;
  });
  const ms = performance.now() - t0;
  const after = await fingerprint();
  committed = after;
  return {
    value,
    proof: {
      cypher: MUTATIONS[scenario],
      params,
      change,
      ms,
      fingerprints: { before, inside: await digest(inside), after },
    },
  };
}

/**
 * A site that evaluates the changed record. `crossed`: pushed past 10 by plus_one; `sender` is then the
 * first sender path past 10, and `later` says that path does not reach the record but is listed after it.
 * `permerror`: under nxdomain the check reaches the missing name. `via`: the site does not name the
 * record; it arrives inside these includes.
 */
export type Site = {
  seed: string;
  rank: number;
  before: number;
  after: number;
  crossed: boolean;
  permerror: boolean;
  sender: string | null;
  needs: number;
  later: boolean;
  via: string[] | null;
};

// Every site that depends on the record, before and inside the change. plus_one reads lookups again and,
// for each site pushed past 10, its sender paths; nxdomain reads which sites now reach a missing name.
async function impactOf(scenario: Impact, vendor: string) {
  const params = { name: vendor };
  const before = run('radius', params);
  const hidden = run('hidden_dependents', params);
  const was = new Map(before.rows.map((r) => [r.seed as string, r.lookups as number]));
  const { value, proof } = await transaction(scenario, { vendor }, () => {
    if (scenario === 'nxdomain') return { after: run('dangling_from_seeds'), senders: [] };
    const after = run('radius', params);
    const crossed = after.rows.filter((r) => was.get(r.seed as string)! <= 10 && (r.lookups as number) > 10);
    return { after, senders: crossed.map((r) => run('senders', { name: r.seed })) };
  });
  const lookups = scenario === 'plus_one' ? new Map(value.after.rows.map((r) => [r.seed as string, r.lookups as number])) : was;
  const permerror = new Set(scenario === 'nxdomain' ? value.after.rows.filter((r) => (r.path as string[]).at(-1) === vendor).map((r) => r.seed as string) : []);
  const pastTen = new Map(value.senders.map((s) => [s.params.name as string, s.rows.find((r) => (r.max_lookups as number) > 10)]));
  // A one-lookup change moves no edge, so the paths to the record are read outside the transaction.
  const paths = [...pastTen.keys()].map((seed) => run('paths', { seed, name: vendor }));
  const reaching = new Map(paths.map((p) => [p.params.seed as string, new Set(p.rows.map((r) => (r.path as string[])[1]))]));
  const via = new Map(hidden.rows.map((r) => [r.seed as string, r.via as string[]]));
  const sites: Site[] = before.rows
    .map((r) => {
      const seed = r.seed as string;
      const path = pastTen.get(seed);
      const sender = (path?.sender as string | undefined) ?? null;
      const after = lookups.get(seed)!;
      return {
        seed,
        rank: r.rank as number,
        before: r.lookups as number,
        after,
        crossed: pastTen.has(seed),
        permerror: permerror.has(seed),
        sender,
        needs: (path?.max_lookups as number | undefined) ?? after,
        later: sender !== null && seed !== vendor && !reaching.get(seed)!.has(sender),
        via: via.get(seed) ?? null,
      };
    })
    .sort((a, b) => a.rank - b.rank);
  const agrees = scenario === 'plus_one' ? run('breaks_if_plus_one', params) : null;
  return { scenario, vendor, sites, before, after: value.after, senders: value.senders, paths, hidden, agrees, proof };
}

const api = {
  async info() {
    await ready;
    return { version: exec(VERSION).rows[0]?.version as string, snapshot, stats: snapshot ? run('stats') : null };
  },

  /** Named queries read the committed graph, so a result holds until a live check writes. */
  async run(query: string, params: Params = {}) {
    await ready;
    const key = `${query} ${JSON.stringify(params)}`;
    if (!runs.has(key)) runs.set(key, run(query, params));
    return runs.get(key)!;
  },

  /** Every record name in the graph, for the record filter. */
  async names() {
    await ready;
    return exec(NAMES).rows.map((r) => r.name as string);
  },

  async check(name: string, fresh = false) {
    await ready;
    const dns = await ensure(name, fresh);
    const params = { name };
    const record = exec(RECORD, params).rows[0] as { status: string; spf: string | null; rank: number | null };
    return {
      dns,
      live: live.has(name),
      snapshot: snapshot?.generated ?? null,
      several: severalSpf.has(name),
      record,
      ...site(name),
      dangling: run('dangling', params),
    };
  },

  /** Cached per change and record until a live check writes; a failed run is not kept. */
  impact(scenario: Impact, vendor: string) {
    const key = `${scenario} ${vendor}`;
    let result = impacts.get(key);
    if (!result) {
      impacts.set(key, (result = ready.then(() => impactOf(scenario, vendor))));
      result.catch(() => impacts.delete(key));
    }
    return result;
  },

  // One site under the same change: the chains that reach the record and its sender ranges before and after.
  async detail(scenario: Impact, vendor: string, seed: string) {
    await ready;
    const read = () => ({ lookups: run('lookups', { name: seed }), senders: run('senders', { name: seed }) });
    return { paths: run('paths', { seed, name: vendor }), before: read(), after: rolledBack(scenario, { vendor }, read).value };
  },

  // I add include:vendor to my own record: the same meter and sender paths, before and inside the change.
  async addInclude(me: string, vendor: string, first = false) {
    await ready;
    if (me === vendor) throw new Error(`${me} cannot include itself.`);
    await ensure(me);
    await ensure(vendor);
    // A second include of the same record is legal, but it is not the change anyone means to preview.
    if (exec(INCLUDED, { me, vendor }).rows[0]!.n) throw new Error(`${me} already includes ${vendor}.`);
    const status = (exec(RECORD, { name: vendor }).rows[0]?.status as string) ?? 'error';
    const before = site(me);
    // Read before the change: afterwards the new include itself would be a path.
    const through = run('paths', { seed: me, name: vendor });
    const { value: after, proof } = await transaction('add_vendor', { vendor, me, first }, () => site(me));
    return { status, before, after, through, proof };
  },
};

export type Api = typeof api;

self.onmessage = async (event: MessageEvent<{ id: number; method: keyof Api; args: unknown[] }>) => {
  const { id, method, args } = event.data;
  try {
    if (!Object.hasOwn(api, method)) throw new Error(`no method ${String(method)}`);
    // @ts-expect-error the client types each call against Api
    const value = await api[method](...args);
    self.postMessage({ id, value });
  } catch (err) {
    self.postMessage({ id, error: err instanceof Error ? err.message : String(err) });
  }
};
