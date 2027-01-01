import { createRoot, type Root } from 'react-dom/client';
import { App } from './App';
import { HassProvider } from './hass/context';
import type { AreaRegistryEntry, DeviceRegistryEntry, FloorRegistryEntry, RawRegistry } from './dashboard/areas';
import type { HassSource } from './types';
import styleText from './styles.css?inline';
import { loadFont } from './home/font';

interface InjectedHass {
  states: HassSource['getStates'] extends () => infer S ? S : never;
  callService: HassSource['callService'];
  connection?: HassSource['connection'];
  services?: Record<string, Record<string, { fields?: Record<string, { required?: boolean }> }>>;
  themes?: { darkMode?: boolean };
  dockedSidebar?: string;
  // Home Assistant already holds its registries, so there is no need to ask for them again.
  entities?: Record<string, { entity_id: string; device_id?: string; area_id?: string; entity_category?: string; hidden?: boolean; platform?: string }>;
  devices?: Record<string, DeviceRegistryEntry>;
  areas?: Record<string, AreaRegistryEntry>;
  floors?: Record<string, FloorRegistryEntry>;
}

/** The registries in the shape the rest of simUI reads. The same object until one of them changes. */
function registryOf() {
  let from: unknown[] = [];
  let made: RawRegistry | undefined;
  return (h: InjectedHass | undefined): RawRegistry | undefined => {
    if (!h?.entities || !h.devices || !h.areas || !h.floors) return undefined; // before 2024.8: ask
    const now = [h.entities, h.devices, h.areas, h.floors];
    if (made && now.every((x, i) => x === from[i])) return made;
    from = now;
    made = {
      areas: Object.values(h.areas),
      floors: Object.values(h.floors),
      devices: Object.values(h.devices),
      entities: Object.values(h.entities).map((e) => ({
        entity_id: e.entity_id, device_id: e.device_id ?? null, area_id: e.area_id ?? null,
        entity_category: e.entity_category ?? null, hidden_by: e.hidden ? 'user' : null, disabled_by: null, platform: e.platform,
      })),
    };
    return made;
  };
}

/**
 * <simui-panel> — the custom element HA mounts. HA pushes a fresh `hass` object
 * into the property on every state change; instead of re-rendering the React
 * root each time, we expose a STABLE HassSource and just notify subscribers, so
 * per-entity components update surgically (no full-tree repaint = no lag).
 */
class SimUiPanel extends HTMLElement {
  private _root?: Root;
  private _mount?: HTMLDivElement;
  private _hass: InjectedHass | undefined;
  private _listeners = new Set<() => void>();
  private _source?: HassSource;
  private _narrow = false;
  private _frame = 0;

  set hass(value: InjectedHass) {
    this._hass = value;
    this._menu();
    if (this._frame || !this._listeners.size) return;
    this._frame = requestAnimationFrame(() => { this._frame = 0; this._listeners.forEach((l) => l()); });
  }
  get hass(): InjectedHass | undefined {
    return this._hass;
  }

  // Home Assistant's own sidebar is out of sight on a phone, and where somebody hid it for good.
  // `data-ha-narrow` then shows the button that opens it.
  set narrow(value: boolean) {
    this._narrow = value;
    this._menu();
  }
  private _menu(): void {
    const on = this._narrow || this._hass?.dockedSidebar === 'always_hidden' ? 'true' : 'false';
    if (this._mount && this._mount.getAttribute('data-ha-narrow') !== on) this._mount.setAttribute('data-ha-narrow', on);
  }
  // simUI owns its own in-panel routing via the location hash (see dashboard/store),
  // which survives reload + Back without depending on HA's path-based route prop.
  set route(_value: unknown) {}
  set panel(_value: unknown) {}

  connectedCallback(): void {
    if (!this._source) {
      const self = this;
      const registry = registryOf();
      this._source = {
        subscribe(listener) {
          self._listeners.add(listener);
          return () => self._listeners.delete(listener);
        },
        getStates: () => (self._hass ? self._hass.states : {}),
        callService: (domain, service, data, target) => self._hass!.callService(domain, service, data, target),
        get connection() {
          return self._hass ? self._hass.connection : undefined;
        },
        get registry() { return registry(self._hass); },
        asks: (id) => Object.values(self._hass?.services?.script?.[id.slice(id.indexOf('.') + 1)]?.fields ?? {}).some((f) => f?.required === true),
        isDark: () => self._hass?.themes?.darkMode ?? true,
      } as HassSource;
    }
    if (!this._mount) {
      const style = document.createElement('style');
      // The build collects every component's CSS here (see vite.config.ts). It has to sit
      // beside the panel: Home Assistant's shadow tree hides anything put in <head>.
      style.textContent = styleText + ((globalThis as { __simuiCss?: string }).__simuiCss ?? '');
      loadFont();
      this.appendChild(style);
      this._mount = document.createElement('div');
      this._mount.className = 'simui-root';
      this._menu();
      this.appendChild(this._mount);
      this._root = createRoot(this._mount);
      // rendered ONCE; updates flow through the source's subscribers
      this._root.render(
        <HassProvider source={this._source}>
          <App />
        </HassProvider>,
      );
    }
  }

  disconnectedCallback(): void {
    this._root?.unmount();
    this._root = undefined;
    this._mount = undefined;
    cancelAnimationFrame(this._frame);
    this._frame = 0;
    this.replaceChildren();
  }
}

if (!customElements.get('simui-panel')) {
  customElements.define('simui-panel', SimUiPanel);
}
