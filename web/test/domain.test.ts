// Typed and linked names are hostile input: they become DNS questions and Cypher parameters.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { parseDomain } from '../src/domain.ts';

test('pasted forms reduce to the DNS name', () => {
  for (const input of [' GitHub.com. ', 'https://www.github.com/login?x=1', 'mailto:noreply@github.com', 'github.com:443']) {
    assert.deepEqual(parseDomain(input), { name: 'github.com' });
  }
  assert.deepEqual(parseDomain('bücher.de'), { name: 'xn--bcher-kva.de' });
  assert.deepEqual(parseDomain('_spf.google.com'), { name: '_spf.google.com' });
});

test('anything that is not a domain name is refused with a reason', () => {
  for (const input of ['', 'localhost', '1.2.3.4', 'a..com', '-bad.com', "x.com' OR 1=1", 'a b.com', `${'a'.repeat(64)}.com`, `${'a.'.repeat(130)}com`, '%{i}.spf.example']) {
    assert.ok('error' in parseDomain(input), input);
  }
});
