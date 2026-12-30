import { createPortal } from 'react-dom';
import { useOverlayRoot } from '../../components/OverlayRoot';

/** Shown once, the first time someone edits cards. The host remembers that it was read. */
export function OnboardingHint({ onDismiss }: { onDismiss: () => void }) {
  return createPortal(
    <div className="simui-overlay simui-coach" role="note">
      <p><b>Tap a card to change it. Drag it to move it.</b> Undo takes back any change.</p>
      <button type="button" className="simui-epill is-strong" onClick={onDismiss}>Got it</button>
    </div>,
    useOverlayRoot() ?? document.body,
  );
}
