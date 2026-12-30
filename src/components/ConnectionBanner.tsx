import { useEffect, useState } from 'react';
import { RefreshCw } from 'lucide-react';
import { useConnectionStatus } from '../hass/context';

/**
 * A small notice that floats at the bottom while Home Assistant does not answer, or has not
 * taken the last change. It waits
 * two seconds: phones drop and regain the connection each time the app opens.
 */
export function ConnectionBanner({ unsaved }: { unsaved: boolean }) {
  const status = useConnectionStatus();
  const [late, setLate] = useState(false);
  useEffect(() => {
    if (status === 'live') { setLate(false); return; }
    const t = window.setTimeout(() => setLate(true), 2000);
    return () => window.clearTimeout(t);
  }, [status]);
  if (status === 'live' ? !unsaved : !late) return null;
  return (
    <div className="simui-conn-banner" role="status" aria-live="polite">
      <RefreshCw size={13} className="simui-conn-ic" aria-hidden="true" />
      <span>{status !== 'live' ? 'Reconnecting to Home Assistant…' : 'Your last change is not saved yet. Trying again…'}</span>
    </div>
  );
}
