// The ten-slot strip: one cell per DNS lookup, a red line after the tenth, red cells past it.
// The same marks at three sizes: the Check meter, tree rows, and list rows.

export const LIMIT = 10;

/** Cells take the verdict colour; past the limit the strip itself turns them red. */
export const toneOf = (lookups: number) => (lookups > LIMIT ? 'text-spent' : lookups >= 9 ? 'text-edge' : 'text-ok');

type Group = { key: string; label: string; mine: number; hidden: number };
type Slot = { group: Group | null; hidden: boolean; first: boolean };

/**
 * Solid cells are lookups the domain owner wrote, hatched ones happen inside
 * vendors' records, outlined ones are budget left.
 */
export function Meter({ groups, active = null, onActive }: { groups: Group[]; active?: string | null; onActive?: (key: string | null) => void }) {
  const slots: Slot[] = groups.flatMap((group) =>
    Array.from({ length: group.mine + group.hidden }, (_, i) => ({ group, hidden: i >= group.mine, first: i === 0 })),
  );
  const tone = toneOf(slots.length);
  while (slots.length < LIMIT) slots.push({ group: null, hidden: false, first: false });

  return (
    <div className="flex h-9 items-stretch sm:h-11" onPointerLeave={() => onActive?.(null)}>
      {slots.map((slot, i) => (
        <div key={i} className={`flex min-w-0 flex-1 ${slot.first && i > 0 ? 'pl-1 sm:pl-1.5' : 'pl-[2px]'}`}>
          {i === LIMIT && <Limit />}
          <div
            title={slot.group ? `${slot.group.label}: ${plural(slot.group.mine + slot.group.hidden, 'lookup')}` : 'unused'}
            onPointerEnter={() => onActive?.(slot.group?.key ?? null)}
            className={[
              'w-full rounded-[3px] transition-opacity',
              !slot.group ? 'border border-line' : slot.hidden ? 'hatch border border-current' : 'bg-current',
              i >= LIMIT ? 'text-fail' : tone,
              active && slot.group && active !== slot.group.key ? 'opacity-25' : '',
            ].join(' ')}
          />
        </div>
      ))}
      {slots.length === LIMIT && <Limit />}
    </div>
  );
}

function Limit() {
  return <div className="mx-1 -my-1.5 w-0.5 shrink-0 rounded-full bg-fail sm:mx-1.5" />;
}

/** The cells of one tree row. */
export function Cells({ mine, hidden, tone }: { mine: number; hidden: number; tone: string }) {
  return (
    <div className="flex gap-[2px]">
      {Array.from({ length: mine + hidden }, (_, i) => (
        <div key={i} className={`h-3.5 w-[7px] rounded-[2px] ${tone} ${i >= mine ? 'hatch border border-current' : 'bg-current'}`} />
      ))}
    </div>
  );
}

/** A lookup count as a row of small cells against the limit. `added` marks the last cells as new. */
export function Budget({ lookups, added = 0 }: { lookups: number; added?: number }) {
  const tone = toneOf(lookups);
  // Twenty cells at most, so a row stays one line on a phone; the number sits next to the strip.
  return (
    <div className="flex shrink-0 items-center gap-[2px]" aria-hidden>
      {Array.from({ length: Math.min(Math.max(LIMIT, lookups), 20) }, (_, i) => (
        <div
          key={i}
          className={[
            'h-3 w-[5px] rounded-[1.5px]',
            i >= lookups ? 'border border-line' : i >= LIMIT ? 'text-fail' : tone,
            i < lookups && i >= lookups - added ? 'hatch border border-current' : i < lookups ? 'bg-current' : '',
            i === LIMIT ? 'ml-1.5' : '',
          ].join(' ')}
        />
      ))}
    </div>
  );
}

export const plural = (n: number, word: string) => `${n.toLocaleString('en-US')} ${word}${n === 1 ? '' : 's'}`;
