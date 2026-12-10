// The crawler (Python) and the live check (this parser) must read a record the same way.
// tests/test_spf.py runs the same cases through crawler/spf.py.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { parseSpf, resolveTree } from '../src/engine/spf.ts';

type Case = { record: string; includes: [number, string][]; redirect: string | null; own_pos: number[]; all: string };

test('the browser parser agrees with the cases shared with the crawler', () => {
  const cases: Case[] = JSON.parse(readFileSync(new URL('../../tests/spf_cases.json', import.meta.url), 'utf8'));
  for (const { record, ...expected } of cases) {
    const { edges, ownPos, all } = parseSpf(record);
    const includes = edges.filter((e) => e.kind === 'include').map((e) => [e.pos, e.to]);
    const redirect = edges.find((e) => e.kind === 'redirect')?.to ?? null;
    assert.deepEqual({ includes, redirect, own_pos: ownPos, all }, expected, record);
  }
});

test('an include loop is reported instead of counted', async () => {
  const records: Record<string, string> = { 'a.test': 'v=spf1 include:b.test -all', 'b.test': 'v=spf1 include:a.test -all' };
  Object.defineProperty(globalThis.navigator, 'onLine', { value: true, configurable: true });
  globalThis.fetch = async (url) => {
    const name = new URL(String(url)).searchParams.get('name')!;
    return Response.json({ Status: 0, Answer: [{ type: 16, data: `"${records[name]}"` }] });
  };
  await assert.rejects(resolveTree('a.test', () => new Set()), /included again inside its own include chain/);
});
