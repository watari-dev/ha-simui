import { useEffect, useMemo, useState } from 'react';
import { createRoot } from 'react-dom/client';
import { App } from './App';
import { HassProvider } from './hass/context';
import { connectDev } from './hass/connectDev';
import { createMockSource } from './hass/mockData';
import { withExtraDevices } from './hass/mockExtra';
import type { HassSource } from './types';
import { loadFont } from './home/font';
import './styles.css';

loadFont();

function DevRoot() {
  const [source, setSource] = useState<HassSource | null>(null);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    const url = import.meta.env.VITE_HASS_URL;
    const token = import.meta.env.VITE_HASS_TOKEN;
    if (url && token) {
      connectDev(url, token).then(setSource).catch((e) => setError(`Could not connect to ${url}: ${e}`));
    } else if (import.meta.env.VITE_SAMPLE_URL && !new URLSearchParams(location.search).has('more')) {
      // A private snapshot of a real home, for trying the layout. Never commit one.
      fetch(import.meta.env.VITE_SAMPLE_URL).then((r) => r.json()).then((d) => setSource(createMockSource(d))).catch((e) => setError(String(e)));
    } else {
      const sample = createMockSource();
      // `?more` adds one of every other kind of device, and things that go wrong.
      setSource(new URLSearchParams(location.search).has('more') ? withExtraDevices(sample) : sample);
    }
  }, []);

  // What each control sends, for checking by hand or from a script: `simuiCalls` in the console.
  const watched = useMemo<HassSource | null>(() => source && {
    ...source,
    callService: (domain, service, data, target) => {
      const log = ((window as unknown as { simuiCalls?: unknown[] }).simuiCalls ??= []);
      log.push([`${domain}.${service}`, target?.entity_id, data ?? {}]);
      return source.callService(domain, service, data, target);
    },
  }, [source]);

  if (error) return <div className="simui-msg">{error}</div>;
  if (!watched) return <div className="simui-msg">Connecting…</div>;
  return (
    <HassProvider source={watched}>
      <App />
    </HassProvider>
  );
}

createRoot(document.getElementById('root')!).render(
  <div className="simui-root">
    <DevRoot />
  </div>,
);
