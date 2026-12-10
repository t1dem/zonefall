// Live SPF resolution over Cloudflare DNS over HTTPS. Produces rows in the
// same shape as the snapshot export (contract, "Browser data"), so the worker
// writes live results and the snapshot with the same statements.
// DNS answers are untrusted input: every name and record is bounded and checked.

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
const MAX_NAMES = 100; // a real tree has 10 to 40 names
const MAX_DEPTH = 10; // the named queries walk at most 10 hops
const TIMEOUT_MS = 5000;
// Paths the named queries would walk from the root (*0..10). Real trees have under 100;
// an include loop with fan-out has billions and would hang the engine.
const MAX_PATHS = 2000;

// Mirrors crawler/spf.py: pos is the 0-based index of the term after v=spf1.
export function parseSpf(record: string) {
  const edges: { to: string; pos: number; kind: EdgeRow['kind'] }[] = [];
  let redirect: string | null = null;
  const ownPos: number[] = [];
  let all = '';
  record.split(/\s+/).filter(Boolean).slice(1).forEach((term, pos) => {
    if (all) return; // RFC 7208 5.1: nothing after `all` is tested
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

/** A name we are willing to ask DNS about: printable ASCII, DNS length limits. */
const askable = (name: string) =>
  /^[\x21-\x7e]+$/.test(name) && name.length <= 253 && name.split('.').every((l) => l.length > 0 && l.length <= 63);

// eTLD+1 without the public suffix list: right for .com/.net/.io and the common
// two-label suffixes, approximate elsewhere. Snapshot rows carry the crawler's exact org.
const TWO_LABEL = /^(co|com|net|org|gov|ac|edu|ne|or)\.[a-z]{2}$/;
function orgOf(name: string) {
  const labels = name.split('.');
  const n = TWO_LABEL.test(labels.slice(-2).join('.')) ? 3 : 2;
  return labels.slice(-n).join('.');
}

/** One TXT question. Throws when Cloudflare cannot give an answer. */
async function fetchTxt(name: string, resolver = 'https://cloudflare-dns.com/dns-query'): Promise<{ status: number; txt: string[] }> {
  if (!navigator.onLine) throw new Error('This browser is offline, so DNS cannot be asked.');
  const url = `${resolver}?name=${encodeURIComponent(name)}&type=TXT`;
  let res: Response | undefined;
  for (let attempt = 0; !res; attempt++) {
    try {
      const r = await fetch(url, { headers: { accept: 'application/dns-json' }, credentials: 'omit', signal: AbortSignal.timeout(TIMEOUT_MS) });
      if (r.status >= 500 && attempt === 0) continue;
      res = r;
    } catch (err) {
      if (err instanceof DOMException && err.name === 'TimeoutError') throw new Error(`Cloudflare DNS did not answer within ${TIMEOUT_MS / 1000} s.`);
      if (attempt === 0) continue;
      throw new Error('Cloudflare DNS could not be reached. Check the connection and try again.');
    }
  }
  if (res.status === 429) throw new Error('Cloudflare DNS is rate limiting this browser. Try again in a minute.');
  if (!res.ok) throw new Error(`Cloudflare DNS answered with HTTP ${res.status}.`);
  const body: unknown = await res.json().catch(() => null);
  if (typeof body !== 'object' || body === null || typeof (body as { Status?: unknown }).Status !== 'number') {
    throw new Error('Cloudflare DNS sent an answer that is not DNS JSON.');
  }
  const { Status, Answer } = body as { Status: number; Answer?: unknown };
  // A TXT answer is one or more quoted strings that join into one record, with \" and \DDD escapes.
  const txt = (Array.isArray(Answer) ? Answer : [])
    .filter((a): a is { type: 16; data: string } => a?.type === 16 && typeof a.data === 'string')
    .map((a) => {
      const strings = [...a.data.matchAll(/"((?:[^"\\]|\\.)*)"/g)];
      if (strings.length === 0) return a.data; // Google sends the joined record without quotes
      return strings.map((m) => m[1]!.replace(/\\(\d{3}|.)/g, (_, c: string) => (c.length === 3 ? String.fromCharCode(Number(c)) : c))).join('');
    });
  return { status: Status, txt };
}

type Resolved = { row: DomainRow; edges: EdgeRow[]; several?: boolean };

/** A record that could not be read: the status the crawl gives a DNS failure. */
const unread = (name: string): DomainRow => ({ name, seed: false, rank: null, status: 'error', spf: null, own_lookups: 0, own_pos: [], all: '', redacted: false, org: orgOf(name) });

async function resolveOne(name: string): Promise<Resolved> {
  const row = unread(name);
  if (name.includes('%')) return { row: { ...row, status: 'macro', org: null }, edges: [] };
  if (!askable(name)) return { row: { ...row, org: null }, edges: [] };
  const answer = await fetchTxt(name);
  if (answer.status === 3) return { row: { ...row, status: 'nxdomain' }, edges: [] };
  if (answer.status !== 0) return { row, edges: [] };
  const spfIn = (txt: string[]) => txt.filter((t) => t.toLowerCase() === 'v=spf1' || t.toLowerCase().startsWith('v=spf1 '));
  let records = spfIn(answer.txt);
  if (records.length === 0) {
    // Some name servers send only part of a large TXT set in some replies (disneyplus.com), so
    // "no SPF" is believed only when a second resolver says it too. The crawler does the same.
    const second = await fetchTxt(name, 'https://dns.google/resolve').catch(() => null);
    if (second?.status === 0) records = spfIn(second.txt);
  }
  if (records.length === 0) return { row: { ...row, status: 'no_spf' }, edges: [] };
  if (records.length > 1) return { row, edges: [], several: true };
  const spf = records[0]!;
  const parsed = parseSpf(spf);
  return {
    row: { ...row, status: 'spf', spf, own_lookups: parsed.ownPos.length, own_pos: parsed.ownPos, all: parsed.all },
    edges: parsed.edges.map((e) => ({ from: name, ...e })),
  };
}

/**
 * Walks the include tree breadth first, at most MAX_DEPTH hops and MAX_NAMES records.
 * Names in `known` are already in the graph and are not fetched. A failure on the root
 * throws; a failure deeper down becomes an `error` record, as in the crawl.
 */
export async function resolveTree(root: string, known: (names: string[]) => Set<string>) {
  const rows: DomainRow[] = [];
  const edges: EdgeRow[] = [];
  const several: string[] = [];
  const seen = new Set([root]);
  let level = [root];
  let unresolved = 0;
  for (let depth = 0; level.length > 0; depth++) {
    const inGraph = known(level);
    const todo = level.filter((n) => !inGraph.has(n));
    const budget = depth > MAX_DEPTH ? 0 : MAX_NAMES - rows.length;
    const results = await Promise.all(
      todo.map(async (name, i): Promise<Resolved> => {
        const unfetched = { row: unread(name), edges: [] };
        if (i >= budget) return (unresolved++, unfetched);
        try {
          return await resolveOne(name);
        } catch (err) {
          if (name === root) throw err;
          return (unresolved++, unfetched);
        }
      }),
    );
    level = [];
    for (const r of results) {
      rows.push(r.row);
      edges.push(...r.edges);
      if (r.several) several.push(r.row.name);
      for (const e of r.edges) if (!seen.has(e.to)) (seen.add(e.to), level.push(e.to));
    }
  }
  if (pathsFrom(root, edges) > MAX_PATHS) {
    throw new Error(`${root}'s include tree has more than ${MAX_PATHS} paths, too many to count here.`);
  }
  return { rows, edges, several, unresolved };
}

/**
 * How many paths of at most MAX_DEPTH hops start at root, counted up to MAX_PATHS + 1.
 * Throws on an include loop: the named queries walk each edge once per path and would
 * report a small number, while a receiver follows the loop past 10 lookups.
 */
function pathsFrom(root: string, edges: EdgeRow[]) {
  const children = new Map<string, EdgeRow[]>();
  for (const e of edges) children.set(e.from, [...(children.get(e.from) ?? []), e]);
  const memo = new Map<string, number>();
  const count = (name: string, ancestors: string[]): number => {
    if (ancestors.includes(name)) {
      throw new Error(`${name} is included again inside its own include chain. A receiver follows the loop past 10 lookups and returns permerror.`);
    }
    const key = `${ancestors.length} ${name}`;
    if (ancestors.length === MAX_DEPTH || !children.has(name)) return 1;
    if (!memo.has(key)) {
      let n = 1;
      for (const e of children.get(name)!) if ((n += count(e.to, [...ancestors, name])) > MAX_PATHS) break;
      memo.set(key, n);
    }
    return memo.get(key)!;
  };
  return count(root, []);
}
