import { flatten, type TreeNode } from '../tree';
import { href } from '../route';

const ROW = 40;
const INDENT = 20;

const STATUS: Record<string, { label: string; tone: string } | undefined> = {
  nxdomain: { label: 'does not exist', tone: 'text-fail' },
  no_spf: { label: 'no SPF record', tone: 'text-fail' },
  error: { label: 'no usable answer', tone: 'text-edge-ink' },
  macro: { label: 'macro, not followed', tone: 'text-ink-3' },
};

/** The include tree as SPF evaluates it, drawn as an indented node-link diagram. */
type Range = { min: number; max: number };

export function Tree({ root, ranges, active, onActive }: { root: TreeNode; ranges: Map<string, Range>; active: string | null; onActive: (key: string | null) => void }) {
  const nodes = flatten(root);
  const row = new Map(nodes.map((n, i) => [n.key, i]));
  const edges = nodes.slice(1).map((n) => {
    const parent = row.get(n.key.slice(0, n.key.lastIndexOf(' > ')))!;
    const x = (n.depth - 1) * INDENT + 12;
    return { key: n.key, branch: n.branch, d: `M${x} ${parent * ROW + ROW / 2 + 6} V${row.get(n.key)! * ROW + ROW / 2 - 6} q0 6 6 6 H${n.depth * INDENT + 5}` };
  });

  return (
    <div className="relative" onPointerLeave={() => onActive(null)}>
      <svg className="pointer-events-none absolute inset-0 overflow-visible text-line" width="100%" height={nodes.length * ROW} aria-hidden>
        {edges.map((e) => (
          <path key={e.key} d={e.d} fill="none" stroke="currentColor" strokeWidth={1.5} className={`transition-opacity ${active && active !== e.branch ? 'opacity-20' : ''}`} />
        ))}
      </svg>
      <ul>
        {nodes.map((n) => (
          <TreeRow key={n.key} node={n} range={ranges.get(n.key)} dim={active !== null && active !== n.branch && n.depth > 0} onActive={onActive} />
        ))}
      </ul>
    </div>
  );
}

function TreeRow({ node, range, dim, onActive }: { node: TreeNode; range?: Range; dim: boolean; onActive: (key: string | null) => void }) {
  const status = STATUS[node.status];
  const isRoot = node.depth === 0;
  const body = (
    <>
      <span className={`shrink-0 rounded-full ${isRoot ? 'size-2.5 bg-ink' : `size-2 ${status?.tone.replace('text-', 'bg-') ?? 'bg-spent'}`}`} />
      <span className={`min-w-0 truncate text-[15px] ${isRoot ? 'font-semibold text-ink' : 'text-ink'}`} title={node.name}>
        {node.name}
      </span>
      {node.kind === 'REDIRECTS' && <span className="shrink-0 text-[13px] text-ink-3">redirect</span>}
      {status && <span className={`shrink-0 text-[13px] font-medium ${status.tone}`}>{status.label}</span>}
      {node.redacted && <span className="hidden shrink-0 text-[13px] text-ink-3 sm:inline">withheld: anyone could register it</span>}
      <span className="min-w-2 flex-1" />
      <span className="flex shrink-0 items-center">
        {range && (
          <span
            title={`Mail matched through ${node.name} needs ${range.min === range.max ? range.max : `${range.min} to ${range.max}`} of 10 allowed lookups`}
            className={`text-right text-[15px] tabular-nums ${range.max > 10 ? 'font-semibold text-fail' : range.max >= 9 ? 'font-semibold text-edge-ink' : 'text-ink-3'}`}
          >
            {range.min === range.max ? range.max : `${range.min}–${range.max}`}
          </span>
        )}
      </span>
    </>
  );
  return (
    <li
      className={`relative flex items-center text-sm transition-opacity ${dim ? 'opacity-35' : ''}`}
      style={{ height: ROW, paddingLeft: node.depth * INDENT }}
      onPointerEnter={() => onActive(isRoot ? null : node.branch)}
    >
      {isRoot ? (
        <div className="flex min-w-0 flex-1 items-center gap-2.5 px-2">{body}</div>
      ) : (
        <a href={href('what-if', node.name)} className="group flex min-w-0 flex-1 items-center gap-2.5 rounded-sm px-2 py-1.5 pointer-coarse:self-stretch pointer-coarse:py-0 hover:bg-sunk" title={`What if ${node.name} changes?`}>
          {body}
        </a>
      )}
    </li>
  );
}
