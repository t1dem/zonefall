import type { Row } from './engine/client';

// One row of queries/tree.cypher: a path from the checked domain to one record.
type TreeRow = { path: string[]; kind: 'INCLUDES' | 'REDIRECTS'; pos: number | null; status: string; own_lookups: number; redacted: boolean };

export type TreeNode = {
  key: string;
  name: string;
  depth: number;
  kind: TreeRow['kind'] | null;
  status: string;
  own: number;
  redacted: boolean;
  children: TreeNode[];
  /** Lookups this node and everything under it spend: its include or redirect, its own terms, its children. */
  cost: number;
  /** Key of the include in the checked domain's own record that leads here. */
  branch: string;
};

/**
 * Builds the evaluation tree from the tree.cypher rows. A record reached twice
 * appears twice, as SPF evaluates it twice. `lookups` comes from lookups.cypher;
 * what the paths do not explain is the root's own a/mx/exists/ptr terms.
 */
export function buildTree(name: string, status: string, rows: Row[], lookups: number) {
  const root: TreeNode = { key: name, name, depth: 0, kind: null, status, own: 0, redacted: false, children: [], cost: 0, branch: name };
  const byKey = new Map([[name, root]]);
  const sorted = (rows as TreeRow[]).toSorted((a, b) => a.path.length - b.path.length || (a.pos ?? 99) - (b.pos ?? 99));
  for (const row of sorted) {
    const key = row.path.join(' > ');
    const parent = byKey.get(row.path.slice(0, -1).join(' > '));
    if (!parent || byKey.has(key)) continue;
    const node: TreeNode = {
      key, name: row.path.at(-1)!, depth: row.path.length - 1, kind: row.kind, status: row.status,
      own: row.own_lookups, redacted: row.redacted, children: [], cost: 0, branch: row.path.length === 2 ? key : parent.branch,
    };
    parent.children.push(node);
    byKey.set(key, node);
  }
  const total = (n: TreeNode): number => (n.cost = 1 + n.own + n.children.reduce((s, c) => s + total(c), 0));
  root.own = lookups - root.children.reduce((s, c) => s + total(c), 0);
  root.cost = lookups;
  return root;
}

export const flatten = (node: TreeNode): TreeNode[] => [node, ...node.children.flatMap(flatten)];

/** Meter groups: the root's own terms, then one group per include the root lists. */
export function meterGroups(root: TreeNode) {
  const groups = root.children.map((c) => ({ key: c.key, label: c.name, mine: 1, hidden: c.cost - 1 }));
  return root.own > 0 ? [{ key: root.key, label: 'your own a, mx, exists, ptr terms', mine: root.own, hidden: 0 }, ...groups] : groups;
}
