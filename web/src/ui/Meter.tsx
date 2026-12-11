// The ten-slot strip: one cell per DNS lookup, a mark after the tenth, red cells past it.
// Cells within the limit are always the same neutral colour, so two strips side by side compare
// by length alone; the verdict colour lives on the number next to them. The one exception is `mark`:
// the include a preview adds is drawn in the action colour, so moving it first or last is visible.

export const LIMIT = 10;

/** The verdict colour of a lookup count. */
export const toneOf = (lookups: number) => (lookups > LIMIT ? 'text-fail' : lookups >= 9 ? 'text-edge' : 'text-ok');

/** The same colour for a count set as small text, which needs the darker shades to stay readable. */
export const inkOf = (lookups: number) => (lookups > LIMIT ? 'text-fail' : lookups >= 9 ? 'text-edge-ink' : 'text-ok-ink');

type Group = { key: string; label: string; mine: number; hidden: number };
type Slot = { group: Group | null; hidden: boolean };

/**
 * Dark cells are lookups the domain owner wrote, light ones happen inside
 * vendors' records, empty ones are budget left. `span` gives strips drawn one above the other the
 * same number of columns, so their marks at 10 line up.
 */
export function Meter({ groups, span = LIMIT, active = null, mark, onActive }: { groups: Group[]; span?: number; active?: string | null; mark?: string; onActive?: (key: string | null) => void }) {
  const slots: Slot[] = groups.flatMap((group) => Array.from({ length: group.mine + group.hidden }, (_, i) => ({ group, hidden: i >= group.mine })));
  while (slots.length < Math.max(LIMIT, span)) slots.push({ group: null, hidden: false });

  return (
    <div className="flex h-3 items-stretch gap-[3px] pt-0 sm:h-3.5" onPointerLeave={() => onActive?.(null)}>
      {slots.map((slot, i) => (
        <div key={i} className="flex min-w-0 flex-1 gap-[3px]">
          {i === LIMIT && <Limit />}
          <div
            title={slot.group ? `${slot.group.label}: ${plural(slot.group.mine + slot.group.hidden, 'lookup')}` : 'unused'}
            onPointerEnter={() => onActive?.(slot.group?.key ?? null)}
            className={[
              'w-full rounded-full transition-[opacity,color,background-color] duration-300',
              i >= LIMIT ? 'text-fail' : slot.group && slot.group.key === mark ? 'text-accent' : 'text-bar',
              !slot.group ? (i >= LIMIT ? '' : 'bg-sunk') : slot.hidden ? 'vendor' : 'bg-current',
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
  return (
    <div className="relative mx-1 -my-1.5 w-0.5 shrink-0 rounded-full bg-ink">
      <span className="absolute top-full left-1/2 mt-1 -translate-x-1/2 text-[12px] font-semibold text-ink tabular-nums">10</span>
    </div>
  );
}

/** A lookup count as a short strip against the limit, for compact rows. */
export function Budget({ lookups }: { lookups: number }) {
  return (
    <div className="flex h-2 w-36 shrink-0 items-stretch gap-[2px]" aria-hidden>
      {Array.from({ length: Math.min(Math.max(LIMIT, lookups), 16) }, (_, i) => (
        <div key={i} className={`min-w-0 flex-1 rounded-full ${i >= lookups ? 'bg-sunk' : i >= LIMIT ? 'bg-fail' : 'bg-bar'} ${i === LIMIT ? 'ml-1.5' : ''}`} />
      ))}
    </div>
  );
}

export const plural = (n: number, word: string) => `${n.toLocaleString('en-US')} ${word}${n === 1 ? '' : 's'}`;
