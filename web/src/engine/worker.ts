// Relate runs here, in memory, off the page thread. The page calls the functions
// in `api` through client.ts; each named query result travels back as a Run.
import type { RelateDb } from '@relate/relate-wasm';
import { resolveTree, type DomainRow, type EdgeRow } from './spf';
import { FINGERPRINT, KNOWN, RECORD, LOAD_SNAPSHOT, MUTATIONS, SCHEMA, VERSION, WRITE_LIVE, type Scenario } from './writes';

const files = import.meta.glob<string>('../../../queries/*.cypher', { query: '?raw', import: 'default', eager: true });
const QUERIES: Record<string, string> = Object.fromEntries(
  Object.entries(files).map(([path, text]) => [path.split('/').pop()!.replace('.cypher', ''), text.trim().replace(/;$/, '')]),
);

export type Row = Record<string, unknown>;
export type Params = Record<string, unknown>;
export type Run = { query: string; cypher: string; params: Params; rows: Row[]; ms: number };
type Envelope = { rows: Row[]; error: string | null; elapsed_ms: number; stats: Record<string, number> };
type Snapshot = { generated: string; domains: (DomainRow & { org: string | null })[]; includes: EdgeRow[] };

let db: RelateDb;
let snapshot: { generated: string; loadMs: number } | null = null;

const ready = (async () => {
  const snapshotResponse = fetch('/graph.json'); // in parallel with the engine download
  const relate = await import(/* @vite-ignore */ new URL('/relate/relate.js', self.location.origin).href);
  await relate.default();
  db = new relate.RelateDb();
  SCHEMA.forEach((s) => exec(s));
  const res = await snapshotResponse;
  if (!res.ok) return; // no snapshot built yet: live checks still work
  const t0 = performance.now();
  const graph: Snapshot = await res.json();
  const orgs = [...new Set(graph.domains.flatMap((d) => (d.org ? [d.org] : [])))];
  const orgIndex = new Map(orgs.map((o, i) => [o, i]));
  const domainIndex = new Map(graph.domains.map((d, i) => [d.name, i]));
  exec(LOAD_SNAPSHOT, {
    orgs,
    domains: graph.domains.map((d) => ({ ...d, org: d.org ? orgIndex.get(d.org) : null })),
    edges: graph.includes.map((e) => ({ ...e, from: domainIndex.get(e.from), to: domainIndex.get(e.to) })),
  });
  snapshot = { generated: graph.generated, loadMs: performance.now() - t0 };
})();

function exec(cypher: string, params: Params = {}): Envelope {
  const envelope: Envelope = JSON.parse(db.execute(cypher, JSON.stringify(params)));
  if (envelope.error) throw new Error(envelope.error);
  return envelope;
}

function run(query: string, params: Params = {}): Run {
  const cypher = QUERIES[query];
  if (!cypher) throw new Error(`queries/${query}.cypher is missing`);
  const envelope = exec(cypher, params);
  return { query, cypher, params, rows: envelope.rows, ms: envelope.elapsed_ms };
}

async function digest(rows: Row[]) {
  const bytes = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(JSON.stringify(rows)));
  const hex = [...new Uint8Array(bytes)].map((b) => b.toString(16).padStart(2, '0')).join('');
  return { domains: new Set(rows.map((r) => r.name)).size, edges: rows.filter((r) => r.rel).length, sha: hex.slice(0, 12) };
}

const api = {
  async info() {
    await ready;
    return { version: exec(VERSION).rows[0]?.version as string, snapshot, stats: snapshot ? run('stats') : null };
  },

  async run(query: string, params: Params = {}) {
    await ready;
    return run(query, params);
  },

  async check(name: string) {
    await ready;
    const known = async (names: string[]) => new Set(exec(KNOWN, { names }).rows.map((r) => r.name as string));
    const inGraph = (await known([name])).has(name);
    let dns = null;
    if (!inGraph) {
      const t0 = performance.now();
      const tree = await resolveTree(name, known);
      WRITE_LIVE.forEach((s) => exec(s, { domains: tree.rows, edges: tree.edges }));
      dns = { names: tree.rows.length, ms: performance.now() - t0 };
    }
    const params = { name };
    const record = exec(RECORD, params).rows[0] as { status: string; spf: string | null; rank: number | null };
    return { dns, record, lookups: run('lookups', params), senders: run('senders', params), tree: run('tree', params), dangling: run('dangling', params) };
  },

  // begin, mutate, read the damage with named queries, roll back. Fingerprints
  // before, inside and after show the change was real and is gone.
  async whatif(scenario: Scenario, vendor: string, me: string) {
    await ready;
    const [query, params]: [string, Params] =
      scenario === 'plus_one' ? ['over_limit', {}] : scenario === 'add_vendor' ? ['lookups', { name: me }] : ['radius', { name: vendor }];
    const before = exec(FINGERPRINT).rows;
    const baseline = run(query, params);
    const t0 = performance.now();
    db.begin();
    let change, damage, inside, paths;
    try {
      change = exec(MUTATIONS[scenario], { vendor, me }).stats;
      damage = run(query, params);
      paths = senderPaths(scenario, baseline.rows, damage.rows, me);
      inside = exec(FINGERPRINT).rows;
    } finally {
      db.rollback();
    }
    const ms = performance.now() - t0;
    const after = exec(FINGERPRINT).rows;
    return {
      mutation: { cypher: MUTATIONS[scenario], params: { vendor, me }, change },
      baseline,
      damage,
      paths,
      agrees: scenario === 'plus_one' ? run('breaks_if_plus_one', { name: vendor }) : null,
      ms,
      fingerprints: { before: await digest(before), inside: await digest(inside), after: await digest(after) },
    };
  },
};

/**
 * Inside the transaction: for each site the change pushes past 10, the first sender
 * path that now needs more than 10 lookups (null when only terms after the last include do).
 */
function senderPaths(scenario: Scenario, baseline: Row[], damage: Row[], me: string) {
  const wasOver = new Set(baseline.map((r) => r.seed));
  const sites =
    scenario === 'plus_one'
      ? damage.filter((r) => !wasOver.has(r.seed)).map((r) => ({ seed: r.seed as string, rank: r.rank as number, lookups: r.lookups as number }))
      : scenario === 'add_vendor' && (damage[0]?.lookups as number) > 10
        ? [{ seed: me, rank: 0, lookups: damage[0]!.lookups as number }]
        : [];
  const runs = sites.map((site) => run('senders', { name: site.seed }));
  return {
    runs,
    sites: sites.map((site, i) => {
      const path = runs[i]!.rows.find((r) => (r.max_lookups as number) > 10);
      return { ...site, sender: (path?.sender as string) ?? null, needs: (path?.max_lookups as number) ?? site.lookups };
    }),
  };
}

export type Api = typeof api;

self.onmessage = async (event: MessageEvent<{ id: number; method: keyof Api; args: unknown[] }>) => {
  const { id, method, args } = event.data;
  try {
    // @ts-expect-error the client types each call against Api
    const value = await api[method](...args);
    self.postMessage({ id, value });
  } catch (err) {
    self.postMessage({ id, error: err instanceof Error ? err.message : String(err) });
  }
};
