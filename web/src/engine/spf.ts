// Live SPF resolution over Cloudflare DNS over HTTPS. Produces rows in the
// same shape as the snapshot export (contract, "Browser data"), so the worker
// writes live results and the snapshot with the same statements.

export type DomainRow = {
  name: string;
  seed: boolean;
  rank: number | null;
  status: 'spf' | 'no_spf' | 'nxdomain' | 'error' | 'macro';
  spf: string | null;
  own_lookups: number;
  own_pos: number[];
  all: string;
  redacted: boolean;
  org: string | null;
};

export type EdgeRow = { from: string; to: string; pos: number; kind: 'include' | 'redirect' };

const LOOKUP_MECHANISMS = new Set(['a', 'mx', 'exists', 'ptr']);
const MAX_NAMES = 80; // a real tree has 10 to 40 names; this stops include loops and abuse

// Mirrors crawler/spf.py: pos is the 0-based index of the term after v=spf1.
export function parseSpf(record: string) {
  const edges: { to: string; pos: number; kind: EdgeRow['kind'] }[] = [];
  let redirect: string | null = null;
  const ownPos: number[] = [];
  let all = '';
  record.split(/\s+/).filter(Boolean).slice(1).forEach((term, pos) => {
    const modifier = /^([a-z][a-z0-9_.-]*)=(.*)$/i.exec(term);
    if (modifier) {
      if (modifier[1]!.toLowerCase() === 'redirect') redirect = target(modifier[2]!);
      return;
    }
    const qualifier = '+-~?'.includes(term[0]!) ? term[0]! : '';
    const body = term.slice(qualifier.length);
    const colon = body.indexOf(':');
    const name = (colon < 0 ? body : body.slice(0, colon)).split('/')[0]!.toLowerCase();
    const rest = colon < 0 ? '' : body.slice(colon + 1);
    if (name === 'include' && rest) edges.push({ to: target(rest), pos, kind: 'include' });
    else if (LOOKUP_MECHANISMS.has(name)) ownPos.push(pos);
    else if (name === 'all') all = qualifier || '+';
  });
  // RFC 7208 6.1: redirect is ignored when the record has an all mechanism.
  if (redirect && !all) edges.push({ to: redirect, pos: -1, kind: 'redirect' });
  return { edges, ownPos, all };
}

const target = (spec: string) => spec.toLowerCase().replace(/\.+$/, '');

// eTLD+1 without the public suffix list: right for .com/.net/.io and the common
// two-label suffixes, approximate elsewhere. Snapshot rows carry the crawler's exact org.
const TWO_LABEL = /^(co|com|net|org|gov|ac|edu|ne|or)\.[a-z]{2}$/;
export function orgOf(name: string) {
  const labels = name.split('.');
  const n = TWO_LABEL.test(labels.slice(-2).join('.')) ? 3 : 2;
  return labels.slice(-n).join('.');
}

async function fetchTxt(name: string): Promise<{ status: number; txt: string[] }> {
  const url = `https://cloudflare-dns.com/dns-query?name=${encodeURIComponent(name)}&type=TXT`;
  for (let attempt = 0; ; attempt++) {
    try {
      const res = await fetch(url, { headers: { accept: 'application/dns-json' } });
      if (!res.ok) throw new Error(`DoH ${res.status}`);
      const body: { Status: number; Answer?: { type: number; data: string }[] } = await res.json();
      // A TXT answer is one or more quoted strings that join into one record.
      const txt = (body.Answer ?? [])
        .filter((a) => a.type === 16)
        .map((a) => [...a.data.matchAll(/"((?:[^"\\]|\\.)*)"/g)].map((m) => m[1]).join(''));
      return { status: body.Status, txt };
    } catch (err) {
      if (attempt === 3) throw err;
    }
  }
}

async function resolveOne(name: string): Promise<{ row: DomainRow; edges: EdgeRow[] }> {
  const row: DomainRow = { name, seed: false, rank: null, status: 'error', spf: null, own_lookups: 0, own_pos: [], all: '', redacted: false, org: orgOf(name) };
  if (name.includes('%')) return { row: { ...row, status: 'macro', org: null }, edges: [] };
  let answer;
  try {
    answer = await fetchTxt(name);
  } catch {
    return { row, edges: [] };
  }
  if (answer.status === 3) return { row: { ...row, status: 'nxdomain' }, edges: [] };
  if (answer.status !== 0) return { row, edges: [] };
  const records = answer.txt.filter((t) => t.toLowerCase() === 'v=spf1' || t.toLowerCase().startsWith('v=spf1 '));
  if (records.length === 0) return { row: { ...row, status: 'no_spf' }, edges: [] };
  if (records.length > 1) return { row, edges: [] };
  const spf = records[0]!;
  const parsed = parseSpf(spf);
  return {
    row: { ...row, status: 'spf', spf, own_lookups: parsed.ownPos.length, own_pos: parsed.ownPos, all: parsed.all },
    edges: parsed.edges.map((e) => ({ from: name, ...e })),
  };
}

/** Walks the include tree breadth first. Names in `known` are already in the graph and are not fetched. */
export async function resolveTree(root: string, known: (names: string[]) => Promise<Set<string>>) {
  const rows: DomainRow[] = [];
  const edges: EdgeRow[] = [];
  const seen = new Set([root]);
  let level = [root];
  while (level.length > 0 && seen.size <= MAX_NAMES) {
    const inGraph = await known(level);
    const results = await Promise.all(level.filter((n) => !inGraph.has(n)).map(resolveOne));
    level = [];
    for (const r of results) {
      rows.push(r.row);
      edges.push(...r.edges);
      for (const e of r.edges) if (!seen.has(e.to)) (seen.add(e.to), level.push(e.to));
    }
  }
  return { rows, edges };
}
