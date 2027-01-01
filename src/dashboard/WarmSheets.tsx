import { useEffect, useState } from 'react';
import { createPortal } from 'react-dom';
import { useOverlayRoot } from '../components/OverlayRoot';
import { colorsOf } from '../components/lightKinds';
import { useHassSource } from '../hass/context';
import { isGone } from './detail/words';
import { DetailContent } from './DetailContent';
import type { HassEntity } from '../types';

const KINDS = ['light', 'media_player', 'climate', 'cover', 'lock', 'binary_sensor', 'sensor'];
const idle = window.requestIdleCallback ?? ((f: () => void) => window.setTimeout(f, 200));

/** One device of a kind, and the one with the most to show. For lamps two together, because that sheet is the longest. */
function sampleOf(all: HassEntity[], kind: string): string | undefined {
  const here = all.filter((e) => e.entity_id.startsWith(`${kind}.`) && !isGone(e));
  if (kind !== 'light') return here[0]?.entity_id;
  const some = (here.filter((e) => colorsOf(e).color).length > 1 ? here.filter((e) => colorsOf(e).color) : here).slice(0, 2);
  return some.length > 1 ? `set:|${some.map((e) => e.entity_id).join()}` : some[0]?.entity_id;
}

/**
 * The first sheet of a kind costs the browser twice as much as the next one. So each kind is made once,
 * out of sight and out of reach, while nobody does anything, and thrown away.
 */
export function WarmSheets() {
  const source = useHassSource();
  const root = useOverlayRoot();
  const [at, setAt] = useState(-1);
  useEffect(() => {
    if (at >= KINDS.length) return;
    let live = true;
    idle(() => { if (live) setAt(at + 1); });
    return () => { live = false; };
  }, [at]);
  const id = KINDS[at] && sampleOf(Object.values(source.getStates()), KINDS[at]);
  if (!id || !root) return null;
  return createPortal(<div className="simui-warm" inert aria-hidden><DetailContent key={id} entityId={id} /></div>, root);
}
