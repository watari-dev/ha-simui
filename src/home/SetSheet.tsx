import { useMemo } from 'react';
import { CircleDot } from 'lucide-react';
import { useEntity, useHassSource } from '../hass/context';
import { useDashboard } from '../dashboard/store';
import { stateWords } from '../dashboard/detail/words';
import { isGuarded } from '../dashboard/rows/guard';
import { domainOf, friendly } from '../util';
import { beepOf, earOf, hazardOf, spotOf } from './hazard';
import { HomeActionsProvider, type HomeActions } from './homeContext';
import type { Line, LineKind } from './model';
import { Disc, Row } from './Row';
import { LineRow } from './rows';
import { useHomeModel } from './useHomeModel';
import './home.css';

const KIND: Record<string, LineKind> = {
  light: 'light', cover: 'cover', fan: 'fan', media_player: 'media', climate: 'climate', lock: 'lock', switch: 'switch',
};

/** `set:Bedside Lamps|light.left,light.right`: the sheet for several devices on one line. */
export function parseSet(id: string): { name: string; ids: string[] } | null {
  if (!id.startsWith('set:')) return null;
  const cut = id.lastIndexOf('|');
  return { name: id.slice(4, cut), ids: id.slice(cut + 1).split(',') };
}

/** Drop the words every name starts with: "Bedside Lamp Left" → "Left", but "Downlight 1" keeps its noun. */
export function shortNames(names: string[]): string[] {
  const words = names.map((n) => n.split(/\s+/));
  let same = 0;
  while (names.length > 1 && words.every((w) => w.length > same + 1 && w[same].toLowerCase() === words[0][same].toLowerCase())) same++;
  if (words.some((w) => /^[#\d]/.test(w[same]))) same = Math.max(0, same - 1);
  return words.map((w) => { const s = w.slice(same).join(' '); return s.charAt(0).toUpperCase() + s.slice(1); });
}

/** The devices behind a group, each with its own control. */
export function Members({ ids }: { ids: string[] }) {
  const source = useHassSource();
  const home = useHomeModel();
  const { openSheet } = useDashboard();
  const lines = useMemo(() => {
    const states = source.getStates();
    const found = ids.filter((id) => states[id]);
    // Water and smoke: only the places, and the one that found something first.
    const danger = found.length > 0 && found.every((id) => hazardOf(states[id]) !== 'Danger');
    const here = danger ? [...found].sort((a, b) => Number(states[b].state === 'on') - Number(states[a].state === 'on')) : found;
    const heard = home?.watch.heard ?? [];
    const names = here.length && here.every((id) => heard.includes(id)) ? here.map((id) => `${earOf(states[id])}, ${beepOf(states[id]).toLowerCase()}`)
      : danger ? here.map((id) => spotOf(states[id]) || friendly(states[id])) : shortNames(here.map((id) => friendly(states[id])));
    return here.map((id, i): Line => {
      // A garage door in a group keeps its careful control.
      const kind = domainOf(id) === 'cover' && isGuarded(id, states) ? 'garage' : KIND[domainOf(id)];
      return { key: id, kind: kind ?? 'contact', name: names[i], ids: [id], quiet: !kind };
    });
  }, [ids.join(), source]); // eslint-disable-line react-hooks/exhaustive-deps
  const actions = useMemo<HomeActions>(() => ({ open: (l) => openSheet(l.ids[0]), menu: () => {}, goPower: () => {} }), []); // eslint-disable-line react-hooks/exhaustive-deps
  if (!lines.length) return null;
  return (
    <HomeActionsProvider value={actions}>
      <section className="sh sd-members" aria-label="Each one">
        {lines.map((l) => (l.quiet ? <PlainRow key={l.key} line={l} ear={home?.watch.heard.includes(l.ids[0])} /> : <LineRow key={l.key} line={l} />))}
      </section>
    </HomeActionsProvider>
  );
}

function PlainRow({ line, ear }: { line: Line; ear?: boolean }) {
  const e = useEntity(line.ids[0]);
  if (!e) return null;
  return <Row line={line} lead={<Disc on={false} label=""><CircleDot size={19} /></Disc>} state={ear && /^(on|off)$/.test(e.state) ? (e.state === 'on' ? 'Alarm heard' : 'Nothing heard') : stateWords(e)} />;
}
