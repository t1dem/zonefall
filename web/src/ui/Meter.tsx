const LIMIT = 10;

type Group = { key: string; label: string; mine: number; hidden: number };
type Slot = { group: Group | null; hidden: boolean; first: boolean };

/**
 * One slot per DNS lookup. Solid cells are lookups the domain owner wrote,
 * hatched ones happen inside vendors' records, dashed ones are budget left.
 * Cells past the limit fall off the shelf.
 */
export function Meter({ groups, tone, active, onActive }: { groups: Group[]; tone: string; active: string | null; onActive: (key: string | null) => void }) {
  const slots: Slot[] = groups.flatMap((group) =>
    Array.from({ length: group.mine + group.hidden }, (_, i) => ({ group, hidden: i >= group.mine, first: i === 0 })),
  );
  while (slots.length < LIMIT) slots.push({ group: null, hidden: false, first: false });

  return (
    <div className="flex h-12 items-start sm:h-14" onPointerLeave={() => onActive(null)}>
      {slots.map((slot, i) => {
        const over = i - LIMIT + 1;
        return (
          <div key={i} className={`flex min-w-0 flex-1 ${slot.first && i > 0 ? 'pl-1.5 sm:pl-2' : 'pl-[3px]'}`}>
            {i === LIMIT && <Limit />}
            <div
              title={slot.group ? `${slot.group.label}: ${slot.group.mine + slot.group.hidden} lookup${slot.group.mine + slot.group.hidden === 1 ? '' : 's'}` : 'unused'}
              onPointerEnter={() => onActive(slot.group?.key ?? null)}
              className={[
                'h-8 w-full rounded-[4px] transition-opacity sm:h-10',
                !slot.group ? 'border border-dashed border-ink-3/50' : slot.hidden ? 'hatch border border-current' : 'bg-current',
                over > 0 ? 'text-fail' : tone,
                active && slot.group && active !== slot.group.key ? 'opacity-25' : '',
              ].join(' ')}
              style={over > 0 ? { transform: `translateY(${over * 2 + 3}px) rotate(${Math.min(over * 6, 40)}deg)` } : undefined}
            />
          </div>
        );
      })}
      {slots.length === LIMIT && <Limit />}
    </div>
  );
}

function Limit() {
  return <div className="mx-1.5 h-12 w-0.5 shrink-0 -translate-y-1 rounded-full bg-fail sm:mx-2 sm:h-14" />;
}

/** The cells of one tree row, the same marks at a smaller size. */
export function Cells({ mine, hidden, tone }: { mine: number; hidden: number; tone: string }) {
  return (
    <div className="flex gap-[2px]">
      {Array.from({ length: mine + hidden }, (_, i) => (
        <div key={i} className={`h-3.5 w-2 rounded-[2px] ${tone} ${i >= mine ? 'hatch border border-current' : 'bg-current'}`} />
      ))}
    </div>
  );
}

/** A lookup count as a row of small cells against the limit, for lists. */
export function Budget({ lookups }: { lookups: number }) {
  return (
    <div className="flex items-center gap-[2px]" title={`${lookups} lookups`}>
      {Array.from({ length: Math.max(LIMIT, lookups) }, (_, i) => (
        <div key={i} className={`h-3 w-1.5 rounded-[1.5px] ${i >= lookups ? 'border border-ink-3/40' : i >= LIMIT ? 'bg-fail' : 'bg-ink'} ${i === LIMIT ? 'ml-1' : ''}`} />
      ))}
    </div>
  );
}
