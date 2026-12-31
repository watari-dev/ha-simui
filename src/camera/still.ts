// Still pictures. One store per connection: a camera shown in three places is fetched once,
// at the size the largest of them needs.

import type { HassEntity, HassSource } from '../types';

const EVERY = 10_000;
const AT_ONCE = 3; // browsers allow about six requests per host; leave room for video
const TIMEOUT = 20_000; // Home Assistant itself gives up after 10 s
const RETRY = [3_000, 10_000, 30_000];
const KEEP = 60_000; // a picture nobody looks at is dropped after this

export interface Picture {
  url: string;
  /** When it was taken, near enough: when the request was answered. */
  at: number;
  ratio: number;
}

/** One place on screen that shows a camera. */
export interface View {
  el: Element;
  seen: boolean;
  /** In a sheet. While one of these is on screen, the page under it can wait. */
  front?: boolean;
}

interface Still {
  id: string;
  pic?: Picture;
  /** Home Assistant says the camera is switched off. */
  off: boolean;
  width: number; // asked for last time
  due: number;
  failed: number;
  live: number;
  run?: AbortController;
  drop?: number;
  views: Set<View>;
  listeners: Set<() => void>;
}

const baseOf = (source: HassSource): string =>
  (source.connection?.options as { auth?: { data?: { hassUrl?: string } } } | undefined)?.auth?.data?.hassUrl ?? location.origin;

/** A camera address with its short-lived token. Never show or log one. */
export function cameraUrl(source: HassSource, kind: 'camera_proxy' | 'camera_proxy_stream', id: string, extra = ''): string {
  const token = source.getStates()[id]?.attributes.access_token ?? '';
  return new URL(`/api/${kind}/${id}?token=${token}${extra}`, baseOf(source)).href;
}

export const absolute = (source: HassSource, path: string) => new URL(path, baseOf(source)).href;

const isGone = (e: HassEntity | undefined) => !e || e.state === 'unavailable';

/** On the screen, and not on a page somebody just left: measuring there makes the browser lay out what is hidden. */
const inSight = (v: View) => v.seen && !v.el.closest('.is-waiting');

class Stills {
  private all = new Map<string, Still>();
  private running = 0;
  private timer: number | undefined;
  private watching = 0;

  constructor(private source: HassSource) {}

  private of(id: string): Still {
    let s = this.all.get(id);
    if (!s) {
      s = { id, off: false, width: 0, due: 0, failed: 0, live: 0, views: new Set(), listeners: new Set() };
      this.all.set(id, s);
    }
    return s;
  }

  picture = (id: string) => this.all.get(id)?.pic;
  isOff = (id: string) => this.all.get(id)?.off ?? false;

  subscribe(id: string, f: () => void) {
    const s = this.of(id);
    s.listeners.add(f);
    return () => { s.listeners.delete(f); };
  }

  watch(id: string, view: View) {
    const s = this.of(id);
    window.clearTimeout(s.drop);
    s.views.add(view);
    if (!this.watching++) document.addEventListener('visibilitychange', this.onVisible);
    return () => {
      s.views.delete(view);
      if (!--this.watching) document.removeEventListener('visibilitychange', this.onVisible);
      if (!s.views.size) {
        s.run?.abort();
        s.drop = window.setTimeout(() => this.forget(s), KEEP);
      }
      this.pump();
    };
  }

  /** The camera is playing: its stills can wait until the returned function is called. */
  hold(id: string) {
    const s = this.of(id);
    s.live++;
    s.run?.abort();
    return () => { s.live--; s.due = 0; this.pump(); };
  }

  /** Ask again now, for example when a camera comes back. */
  refresh(id: string) {
    const s = this.of(id);
    s.due = 0;
    s.failed = 0;
    this.pump();
  }

  private onVisible = () => {
    if (document.hidden) { window.clearTimeout(this.timer); for (const s of this.all.values()) s.run?.abort(); }
    else this.pump();
  };

  private forget(s: Still) {
    if (s.views.size || s.live) return;
    if (s.pic) URL.revokeObjectURL(s.pic.url);
    this.all.delete(s.id);
  }

  private size(s: Still): [number, number] {
    let w = 0;
    let h = 0;
    for (const v of s.views) if (inSight(v) && v.el.clientWidth > w) { w = v.el.clientWidth; h = v.el.clientHeight; }
    if (!w) return [0, 0];
    const wide = Math.ceil((w * Math.min(window.devicePixelRatio || 1, 2)) / 160) * 160;
    return [wide, Math.ceil((wide * h) / w)];
  }

  /** Start what is due, and sleep until the next one is. */
  pump = () => {
    window.clearTimeout(this.timer);
    if (document.hidden) return;
    const states = this.source.getStates();
    const front = [...this.all.values()].some((s) => [...s.views].some((v) => v.front && inSight(v)));
    const now = Date.now();
    const due: Still[] = [];
    let next = Infinity;
    for (const s of this.all.values()) {
      if (s.live || s.run || ![...s.views].some((v) => inSight(v) && (!front || v.front))) continue;
      const own = String(states[s.id]?.attributes.entity_picture ?? '');
      const sample = own.startsWith('data:'); // the sample home draws its own
      const width = this.size(s)[0];
      const sharper = s.width > 0 && !s.failed && width > s.width;
      if (s.due <= now || sharper) {
        if (!isGone(states[s.id]) && (sample || (width && this.source.connection))) { due.push(s); continue; }
        // Offline: it asks again by itself when it is back. No width: not laid out yet.
        s.due = isGone(states[s.id]) ? now + EVERY : this.source.connection ? now + 500 : Infinity;
      }
      next = Math.min(next, s.due);
    }
    due.sort((a, b) => a.due - b.due);
    for (const s of due.slice(0, Math.max(0, AT_ONCE - this.running))) void this.load(s);
    if (next < Infinity) this.timer = window.setTimeout(this.pump, Math.max(50, next - now));
  };

  private async load(s: Still) {
    const e = this.source.getStates()[s.id];
    const own = String(e.attributes.entity_picture ?? '');
    const sample = own.startsWith('data:');
    const [w, h] = this.size(s);
    const token = e.attributes.access_token;
    const run = (s.run = new AbortController());
    const timer = window.setTimeout(() => run.abort('slow'), TIMEOUT);
    this.running++;
    let url = '';
    try {
      const r = await fetch(sample ? own : cameraUrl(this.source, 'camera_proxy', s.id, `&width=${w}&height=${h}`), { signal: run.signal, cache: 'no-store' });
      if (!r.ok) {
        s.off = r.status === 503;
        // The token changes every five minutes: go again at once when there is a newer one.
        if (r.status === 403 && this.source.getStates()[s.id]?.attributes.access_token !== token) { s.failed = 0; s.due = 0; } else throw 0;
      } else {
        const at = Date.now();
        url = URL.createObjectURL(await r.blob());
        const img = new Image();
        img.src = url;
        await img.decode();
        if (run.signal.aborted) throw 0;
        const old = s.pic?.url;
        s.pic = { url, at, ratio: img.naturalWidth / img.naturalHeight || 16 / 9 };
        s.off = false;
        s.width = w;
        s.failed = 0;
        s.due = sample ? Infinity : Date.now() + EVERY;
        url = '';
        s.listeners.forEach((f) => f());
        // Everyone has the new one by now; a decoded picture outlives its address.
        if (old) window.setTimeout(() => URL.revokeObjectURL(old), 1000);
      }
    } catch {
      if (url) URL.revokeObjectURL(url);
      // Called off by us: no fault of the camera. Otherwise the last picture stays and grows old.
      if (run.signal.aborted && run.signal.reason !== 'slow') s.due = 0;
      else { s.due = Date.now() + RETRY[Math.min(s.failed++, RETRY.length - 1)]; s.listeners.forEach((f) => f()); }
    } finally {
      window.clearTimeout(timer);
      s.run = undefined;
      this.running--;
      this.pump();
    }
  }
}

const stores = new WeakMap<HassSource, Stills>();
export function stillsOf(source: HassSource): Stills {
  let s = stores.get(source);
  if (!s) stores.set(source, (s = new Stills(source)));
  return s;
}
