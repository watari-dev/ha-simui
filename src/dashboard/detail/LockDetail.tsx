import { Lock, LockOpen } from 'lucide-react';
import type { HassEntity } from '../../types';
import { friendly } from '../../util';
import { ConfirmButton } from '../../components/Controls';
import { Slide } from '../../components/Slide';
import { useAct } from '../../components/useAct';
import { CodePad, codeKind, useCode } from './Code';
import { Body, Headline } from './parts';
import { DoorScene } from './scenes';
import { can, isGone } from './words';

const OPEN = 1;

export function LockDetail({ e }: { e: HassEntity }) {
  const { act, problem } = useAct(e.entity_id);
  const box = useCode();
  const kind = codeKind(e.attributes.code_format);
  const name = friendly(e);
  const locked = e.state === 'locked' || e.state === 'locking';
  const busy = ['locking', 'unlocking', 'opening'].includes(e.state);
  // Jammed, not known, or a lock that cannot report: offer both ways.
  const unsure = ['jammed', 'unknown'].includes(e.state) || e.attributes.assumed_state === true;
  const send = (what: 'lock' | 'unlock' | 'open') => void act(`lock.${what}`, box.take());

  return (
    <Body e={e} problem={problem} more={{ omit: ['changed_by'] }}>
      <Headline e={e} />
      {!isGone(e) && (
        <>
          {/* Beside the number keys a phone has no room for the picture. */}
          {kind !== 'digits' && <DoorScene open={e.state === 'open' || e.state === 'opening'} />}
          {kind && <CodePad box={box} kind={kind} onEnter={() => send(locked || unsure ? 'unlock' : 'lock')} />}
          {(locked || unsure) && (
            <Slide
              name={`Unlock ${name}`}
              words={e.state === 'locking' ? 'Locking' : 'Slide to unlock'}
              again="Tap again to unlock"
              side="right"
              icon={<Lock size={19} strokeWidth={2.2} />}
              busy={busy}
              onAct={() => send('unlock')}
            />
          )}
          {(!locked || unsure) && (
            <Slide
              name={`Lock ${name}`}
              words={busy && !unsure ? 'One moment' : 'Lock'}
              again="Lock"
              icon={<LockOpen size={19} strokeWidth={2.2} />}
              hot={!unsure || e.state === 'jammed'}
              busy={busy}
              tap
              onAct={() => send('lock')}
            />
          )}
          {can(e, OPEN) && !busy && e.state !== 'open' && (
            <div className="sd-buttons">
              <ConfirmButton className="sh-pill" name={`Open the latch of ${name}`} again="Tap again to open" onConfirm={() => send('open')}>Open the latch</ConfirmButton>
            </div>
          )}
        </>
      )}
    </Body>
  );
}
