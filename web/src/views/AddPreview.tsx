import { useRelate } from '../useRelate';
import { buildTree, meterGroups } from '../tree';
import type { Result } from '../engine/client';
import { Meter, toneOf } from '../ui/Meter';
import { Proof } from '../ui/Proof';
import { Cypher } from '../ui/Cypher';
import { range } from '../ui/bits';

type Report = Result<'addInclude'>['before'];

/** I add include:vendor to my record, first or last: the same meter before and inside the change, and the sender paths past 10. */
export function AddPreview({ me, vendor, first = false }: { me: string; vendor: string; first?: boolean }) {
  const add = useRelate('addInclude', me, vendor, first);
  if (add.error) {
    return (
      <p role="alert" className="text-fail">
        {add.error}
      </p>
    );
  }
  // A quick first answer appears in one step, without a line of placeholder before it.
  if (!add.data) return add.loading ? <p className="text-[15px] text-ink-3">Running include:{vendor} on {me} inside a transaction…</p> : null;

  const { before, after, status, through, proof } = add.data;
  // The previous preview stays, faded and inert, while this one runs.
  const stale = proof.params.me !== me || proof.params.vendor !== vendor || proof.params.first !== first;
  const via = [...new Set(through.rows.map((r) => (r.path as string[])[1]!))];
  const now = lookupsOf(before);
  const then = lookupsOf(after);
  const past = after.senders.rows.filter((s) => (s.max_lookups as number) > 10);
  return (
    <div aria-busy={stale} className={`transition-opacity ${stale ? 'pointer-events-none opacity-40' : ''}`}>
      <div className="grid max-w-2xl grid-cols-[4.5rem_minmax(0,1fr)] items-center gap-x-5 gap-y-8">
        <Label text="now" lookups={now} />
        <Meter groups={groupsOf(me, before)} span={Math.max(now, then)} />
        <Label text="after" lookups={then} />
        <Meter groups={groupsOf(me, after)} span={Math.max(now, then)} mark={`${me} > ${vendor}`} />
      </div>

      <div className="mt-8 space-y-2 text-base leading-relaxed text-ink-2">
        {status === 'nxdomain' || status === 'no_spf' ? (
          <p className="text-fail">
            {vendor} {status === 'nxdomain' ? 'does not exist' : 'has no SPF record'}, so a check that reaches it returns permerror.
          </p>
        ) : null}
        {via.length > 0 && (
          <p className="text-edge [overflow-wrap:anywhere]">
            {me} already evaluates {vendor} inside {via.join(', ')}. Adding it again authorises no new sender and costs {then - now} more{' '}
            {then - now === 1 ? 'lookup' : 'lookups'}.
          </p>
        )}
        {then <= 10 ? (
          <p>
            {me} can add include:{vendor} and stay within the limit: read to the end, the record needs {then} of 10 allowed lookups.
          </p>
        ) : past.length > 0 ? (
          <ul className="space-y-1.5">
            {past.map((s) => (
              <li key={String(s.pos)} className="[overflow-wrap:anywhere]">
                Mail through <span className="font-medium text-ink">{String(s.sender)}</span> needs{' '}
                <span className="font-semibold text-fail">{range(s)}</span> of 10 allowed lookups on this path.
              </li>
            ))}
          </ul>
        ) : (
          <p>
            Mail that matches no include needs <span className="text-fail">{then}</span> of 10 allowed lookups and returns permerror.
          </p>
        )}
      </div>

      <Proof proof={proof} reads={[['lookups', `${now} → ${then}`], ['senders', 'per sender path'], ['tree', 'for the meter']]} />
      <Cypher runs={[after.lookups, after.senders, after.tree]} note="Read with the same named queries before the change and inside the transaction." />
    </div>
  );
}

const lookupsOf = (r: Report) => Number(r.lookups.rows[0]?.lookups ?? 0);

function groupsOf(me: string, r: Report) {
  return meterGroups(buildTree(me, 'spf', r.tree.rows, lookupsOf(r)), r.senders.rows);
}

function Label({ text, lookups }: { text: string; lookups: number }) {
  return (
    <div className="flex min-w-0 items-baseline justify-between gap-2">
      <span className="text-[13px] text-ink-3">{text}</span>
      <span className={`text-2xl font-semibold tabular-nums ${toneOf(lookups)}`}>{lookups}</span>
    </div>
  );
}
