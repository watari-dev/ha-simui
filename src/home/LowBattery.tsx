import { useAggregate } from '../hass/context';
import { friendly } from '../util';

/** Low enough to buy a new one today. */
const LOW = 15;

/** One quiet line: locks and sensors whose battery is almost gone. */
export function LowBattery({ ids, onOpen }: { ids: string[]; onOpen: (id: string) => void }) {
  const low = useAggregate((s) => ids
    .filter((id) => { const v = Number(s[id]?.state || NaN); return v >= 0 && v <= LOW; })
    .sort((a, b) => Number(s[a].state) - Number(s[b].state))
    .map((id) => `${id}|${friendly(s[id]).replace(/\s*battery(\s*(level|state|percentage))?$/i, '')} ${Math.round(Number(s[id].state))}%`)
    .join('\n'), ids);
  if (!low) return null;
  const rows = low.split('\n').map((r) => r.split('|'));
  const names = rows.slice(0, 3).map((r) => r[1]).join(', ');
  return (
    <button type="button" className="sh-aside" onClick={() => onOpen(rows[0][0])}>
      Low battery: {names}{rows.length > 3 ? ` and ${rows.length - 3} more` : ''}
    </button>
  );
}
