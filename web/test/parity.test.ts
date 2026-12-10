// Relate WASM, loaded from data/graph.json the way the browser loads it, must return the
// rows the CLI returned from store/zonefall.rl (tests/golden, written by build/golden.py),
// and a rolled-back what-if must leave the graph as it was.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readdirSync, readFileSync } from 'node:fs';
import { FINGERPRINT, LOAD_SNAPSHOT, MUTATIONS, SCHEMA } from '../src/engine/writes.ts';

const engine = new URL('../node_modules/@relate/relate-wasm/', import.meta.url);
const relate = await import(new URL('relate.js', engine).href);
relate.initSync({ module: readFileSync(new URL('relate_bg.wasm', engine)) });
const db = new relate.RelateDb();
const run = (cypher: string, params = {}) => {
  const envelope = JSON.parse(db.execute(cypher, JSON.stringify(params)));
  assert.equal(envelope.error, null);
  return envelope.rows;
};

const root = new URL('../../', import.meta.url);
const graph = JSON.parse(readFileSync(new URL('data/graph.json', root), 'utf8'));
const orgs = [...new Set(graph.domains.flatMap((d: { org: string | null }) => (d.org ? [d.org] : [])))];
const domainIndex = new Map(graph.domains.map((d: { name: string }, i: number) => [d.name, i]));
SCHEMA.forEach((s) => run(s));
run(LOAD_SNAPSHOT, {
  orgs,
  domains: graph.domains.map((d: { org: string | null }) => ({ ...d, org: d.org ? orgs.indexOf(d.org) : null })),
  edges: graph.includes.map((e: { from: string; to: string }) => ({ ...e, from: domainIndex.get(e.from), to: domainIndex.get(e.to) })),
});
const query = (name: string) => readFileSync(new URL(`queries/${name}.cypher`, root), 'utf8');

// The app runs every named query as PROFILE, read-only, to show the plan next to the rows.
for (const file of readdirSync(new URL('tests/golden/', root))) {
  const golden = JSON.parse(readFileSync(new URL(`tests/golden/${file}`, root), 'utf8'));
  test(`${golden.query}.cypher returns the CLI's rows`, () => {
    const envelope = JSON.parse(db.execute(`PROFILE ${query(golden.query)}`, JSON.stringify(golden.params), { readOnly: true }));
    assert.equal(envelope.error, null);
    assert.deepEqual(envelope.rows, golden.rows);
    assert.equal(envelope.plan.root.actual.rows, golden.rows.length);
  });
}

test('an include added first is evaluated before every sender', () => {
  const senders = (first: boolean) => {
    db.begin();
    run(MUTATIONS.add_vendor, { me: 'posthog.com', vendor: 'spf.protection.outlook.com', first });
    const rows = run(query('senders'), { name: 'posthog.com' });
    db.rollback();
    return rows.map((s: { sender: string; max_lookups: number }) => [s.sender, s.max_lookups]);
  };
  const first = senders(true);
  assert.deepEqual([first[0], first.at(-1)], [['spf.protection.outlook.com', 1], ['mailgun.org', 11]]);
  assert.deepEqual(senders(false).slice(-2), [['mailgun.org', 10], ['spf.protection.outlook.com', 11]]);
});

test('a rolled-back what-if leaves the graph unchanged', () => {
  const before = run(FINGERPRINT);
  db.begin();
  run(MUTATIONS.plus_one, { vendor: 'sendgrid.net' });
  const inside = run(query('over_limit'));
  db.rollback();
  assert.notDeepEqual(inside, run(query('over_limit')));
  assert.deepEqual(run(FINGERPRINT), before);
});
