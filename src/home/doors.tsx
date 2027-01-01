// Ways in: garage doors and gates, locks, valves, door and window sensors, the alarm, sirens.
// Nothing here opens or sounds on a tap. Opening takes a slide on the bolt.

import type { ReactNode } from 'react';
import { ArrowUpToLine, Droplet, Megaphone, Shield, ShieldAlert, ShieldCheck, Square } from 'lucide-react';
import { SureButton } from '../dashboard/rows/controls';
import { heldFor, prettyState, supportsFeature } from '../util';
import { useHomeActions } from './homeContext';
import { Bolt, LockBolt } from './LockBolt';
import { DoorPicture, GaragePicture, PanePicture } from './pictures';
import { ICON, type P } from './rowTypes';
import { Disc, Row } from './Row';
import { useLineCall } from './useLine';
import { useAggregate } from '../hass/context';
import { useTimed } from '../camera/words';
import { ajar } from './status';
import { watched } from './model';

const MOVING: Record<string, string> = { opening: 'Opening', closing: 'Closing' };

/** What a door says and the bolt that works it. A row and the picture on Home both draw it. */
export interface DoorFace { hot: boolean; open: boolean; words: string; control: ReactNode; /** The safe direction, when it is not safe now: "Lock", "Close". */ makeSafe?: { word: string; run: () => void } }

export function useGarage({ line, e }: P): DoorFace & { pos: number } {
  const call = useLineCall(line.ids);
  const moving = MOVING[e.state];
  // While it closes, the useful thing is to open it again.
  const shut = e.state === 'closed' || e.state === 'closing';
  const pos = Number(e.attributes.current_position ?? (shut ? 0 : 100));
  return {
    hot: e.state === 'open' && !line.quiet,
    open: !shut,
    pos,
    words: moving ?? (e.state === 'unknown' ? 'No report yet' : shut ? 'Closed' : pos < 100 ? `${Math.round(pos)}% open` : 'Open'),
    makeSafe: e.state === 'open' ? { word: 'Close', run: () => void call('cover', 'close_cover') } : undefined,
    control: moving && supportsFeature(e, 8) ? (
      <button type="button" className="sh-pill" onClick={() => call('cover', 'stop_cover')}>
        <Square size={11} fill="currentColor" aria-hidden /> Stop
      </button>
    ) : (
      <Bolt
        label={line.name}
        safe={shut}
        words={{ close: 'Close', open: 'Open' }}
        icon={<ArrowUpToLine size={16} strokeWidth={2.2} style={shut ? undefined : { transform: 'rotate(180deg)' }} />}
        onClose={() => call('cover', 'close_cover')}
        onOpen={() => call('cover', 'open_cover')}
      />
    ),
  };
}

export function GarageRow(p: P) {
  const f = useGarage(p);
  const person = p.e.attributes.device_class === 'door';
  return <Row line={p.line} className={f.hot ? 'is-hot' : ''} lead={person ? <DoorPicture open={f.open} /> : <GaragePicture open={f.pos} />} state={f.words} control={f.control} />;
}

const LOCK: Record<string, string> = {
  locked: 'Locked', unlocked: 'Unlocked', locking: 'Locking', unlocking: 'Unlocking', jammed: 'Jammed', open: 'Open', opening: 'Opening',
  unknown: 'No report yet',
};

export function useLock({ line, e }: P): DoorFace {
  const call = useLineCall(line.ids);
  const { open } = useHomeActions();
  const locked = e.state === 'locked' || e.state === 'locking';
  const standing = useAggregate((s) => ajar(line, s), watched(line));
  // A lock that wants a code is worked from its sheet, which has the keypad.
  const code = !!e.attributes.code_format;
  const lock = () => (code ? open(line) : void call('lock', 'lock'));
  return {
    hot: standing || !(locked || e.state === 'unknown'),
    open: standing || e.state === 'open',
    words: standing ? 'Open' : LOCK[e.state] ?? prettyState(e.state),
    makeSafe: !standing && ['unlocked', 'jammed', 'open'].includes(e.state) ? { word: 'Lock', run: lock } : undefined,
    control: (
      <LockBolt
        name={line.name}
        locked={locked}
        busy={['locking', 'unlocking', 'opening'].includes(e.state)}
        onLock={lock}
        onUnlock={() => (code ? open(line) : void call('lock', 'unlock'))}
      />
    ),
  };
}

export function LockRow(p: P) {
  const f = useLock(p);
  return <Row line={p.line} className={f.hot ? 'is-hot' : ''} lead={<DoorPicture open={f.open} />} state={f.words} control={f.control} />;
}

export function ValveRow({ line, e }: P) {
  const call = useLineCall(line.ids);
  const shut = e.state === 'closed' || e.state === 'closing';
  return (
    <Row
      line={line}
      className={shut ? '' : 'is-lit is-plain'}
      lead={<Disc on={!shut} label=""><Droplet {...ICON} /></Disc>}
      state={MOVING[e.state] ?? (e.state === 'unknown' ? 'No report yet' : shut ? 'Closed' : 'Open')}
      control={(
        <Bolt
          label={line.name}
          safe={shut}
          words={{ close: 'Close', open: 'Open' }}
          icon={<Droplet size={16} strokeWidth={2.2} fill={shut ? 'none' : 'currentColor'} />}
          onClose={() => call('valve', 'close_valve')}
          onOpen={() => call('valve', 'open_valve')}
        />
      )}
    />
  );
}

export function ContactRow({ line, e }: P) {
  const open = e.state === 'on';
  const words = useTimed((now) => (open ? heldFor('Open', e.last_changed, now) : ''));
  const pane = e.attributes.device_class === 'window' || /window|slid/i.test(line.name);
  return (
    <Row
      line={line}
      lead={pane ? <PanePicture open={open} /> : <DoorPicture open={open} />}
      state={open ? words : e.state === 'unknown' ? 'No report yet' : 'Closed'}
    />
  );
}

const ALARM: Record<string, string> = {
  disarmed: 'Off', armed_home: 'On, home', armed_away: 'On, away', armed_night: 'On, night', armed_vacation: 'On, holiday',
  armed_custom_bypass: 'On', triggered: 'Gone off', pending: 'About to go off', arming: 'Turning on',
};

export function AlarmRow({ line, e }: P) {
  const { open } = useHomeActions();
  const hot = e.state === 'triggered' || e.state === 'pending';
  const on = e.state !== 'disarmed' && e.state !== 'unknown';
  const Icon = hot ? ShieldAlert : on ? ShieldCheck : Shield;
  return (
    <Row
      line={line}
      className={`${hot ? 'is-hot' : ''} ${on ? 'is-lit is-plain' : ''}`}
      lead={<Disc on={on} label=""><Icon {...ICON} /></Disc>}
      state={ALARM[e.state] ?? prettyState(e.state)}
      control={<button type="button" className="sh-pill" onClick={() => open(line)}>{on ? 'Turn off' : 'Turn on'}</button>}
    />
  );
}

/** Loud enough to wake a street, so it asks first. */
export function SirenRow({ line, e }: P) {
  const call = useLineCall(line.ids);
  const on = e.state === 'on';
  return (
    <Row
      line={line}
      className={on ? 'is-hot' : ''}
      lead={<Disc on={false} label=""><Megaphone {...ICON} /></Disc>}
      state={on ? 'Sounding' : e.state === 'unknown' ? 'No report yet' : 'Off'}
      control={<SureButton label={on ? 'Turn off' : 'Sound'} name={line.name} onSure={() => call('siren', on ? 'turn_off' : 'turn_on')} />}
    />
  );
}
