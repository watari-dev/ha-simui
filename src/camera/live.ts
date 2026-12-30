// One camera, live. WebRTC first; Home Assistant's HLS joins after three seconds if that is
// slow; then its picture stream; and when nothing works the still stays. Only one camera
// plays at a time. No React in here: useCameraLive.ts is the thin layer on top.

import type { Connection } from 'home-assistant-js-websocket';
import type { HassSource } from '../types';
import { supportsFeature } from '../util';
import { absolute, cameraUrl, stillsOf } from './still';
import { playWebRtc } from './webrtc';

type Kind = 'webrtc' | 'hls' | 'mjpeg';
export type Phase = 'idle' | 'connecting' | 'live' | 'reconnecting' | 'blocked' | 'failed';
export interface LiveState { phase: Phase; via?: Kind; hasAudio: boolean; muted: boolean; ratio?: number }

const STREAM = 2; // CameraEntityFeature.STREAM
const HEAD_START = 3_000;
const WEBRTC_FIRST_FRAME = 60_000; // it has its own, shorter limits for each step
const HLS_FIRST_FRAME = 20_000;
const MJPEG_FIRST_FRAME = 12_000;
const HIDDEN_GRACE = 30_000;
const RETRY = [1_000, 4_000, 10_000];
const STEADY = 30_000; // playing this long earns fresh retries
const FROZEN = 15_000;
const FADE = 250;

interface Attempt {
  kind: Kind;
  el: HTMLVideoElement | HTMLImageElement;
  run: AbortController;
  audio: boolean;
  timer?: number;
}

/** The Companion apps freeze a hidden page's timers, so there a stream has to end at once. */
const inApp = (): boolean => {
  const w = window as unknown as { webkit?: { messageHandlers?: { getExternalAuth?: unknown } }; externalApp?: unknown; externalAppV2?: unknown };
  return !!(w.webkit?.messageHandlers?.getExternalAuth || w.externalApp || w.externalAppV2);
};
const inPicture = (v: Element | undefined): boolean =>
  !!document.pictureInPictureElement || (v as { webkitPresentationMode?: string } | undefined)?.webkitPresentationMode === 'picture-in-picture';

let playing: LivePlayer | undefined;

export class LivePlayer {
  state: LiveState = { phase: 'connecting', hasAudio: false, muted: true };
  private run?: AbortController; // one per start; aborting it is the only way anything stops
  private attempts: Attempt[] = [];
  private tried = new Set<Kind>();
  private shown?: Attempt;
  private types: string[] = [];
  private retries = 0;
  private liveSince = 0;
  private release?: () => void;
  private frozen?: HTMLCanvasElement;
  private hideTimer?: number;
  private ignoreHiddenUntil = 0;
  private watch?: number;
  private closed = false;

  constructor(private source: HassSource, private id: string, private host: HTMLElement, private onChange: (s: LiveState) => void) {
    playing?.close();
    playing = this;
    document.addEventListener('visibilitychange', this.onVisible);
    window.addEventListener('pagehide', this.pause);
    this.connection?.addEventListener('ready', this.onReady);
    this.connection?.addEventListener('disconnected', this.onDrop);
    if (!document.hidden) void this.start();
  }

  private get connection(): Connection | undefined { return this.source.connection; }

  close() {
    if (this.closed) return;
    this.closed = true;
    if (playing === this) playing = undefined;
    document.removeEventListener('visibilitychange', this.onVisible);
    window.removeEventListener('pagehide', this.pause);
    this.connection?.removeEventListener('ready', this.onReady);
    this.connection?.removeEventListener('disconnected', this.onDrop);
    window.clearTimeout(this.hideTimer);
    this.stop();
    this.thaw();
  }

  retry() {
    this.retries = 0;
    void this.start();
  }

  /** Call from the tap itself: browsers only allow sound then. */
  toggleSound() {
    const muted = !this.state.muted;
    this.set({ muted });
    this.play(muted);
  }

  /** Our own full-screen tap makes the phone apps hide the page for a moment. */
  expectHidden() { this.ignoreHiddenUntil = Date.now() + 1000; }

  get video(): HTMLVideoElement | undefined {
    return this.shown?.el instanceof HTMLVideoElement ? this.shown.el : undefined;
  }

  // ── start and stop ─────────────────────────────────────────────────────────

  private set(s: Partial<LiveState>) {
    if (this.closed) return;
    this.state = { ...this.state, ...s };
    this.onChange(this.state);
  }

  private after(ms: number, f: () => void) {
    const { signal } = this.run!;
    const t = window.setTimeout(f, ms);
    signal.addEventListener('abort', () => window.clearTimeout(t), { once: true });
  }

  private stop() {
    this.run?.abort();
    this.run = undefined;
    for (const a of [...this.attempts]) this.end(a);
    this.shown = undefined;
    window.clearInterval(this.watch);
    this.release?.();
    this.release = undefined;
  }

  private async start() {
    this.stop();
    const { signal } = (this.run = new AbortController());
    this.tried.clear();
    const e = this.source.getStates()[this.id];
    if (!this.connection || !e) return this.set({ phase: 'idle' });
    this.set({ phase: this.retries ? 'reconnecting' : 'connecting', via: undefined, hasAudio: false });

    this.types = [];
    if (supportsFeature(e, STREAM)) {
      const late = new Promise<never>((_, no) => this.after(8000, () => no(new Error('slow'))));
      try {
        const r = await Promise.race([
          this.connection.sendMessagePromise<{ frontend_stream_types?: string[] }>({ type: 'camera/capabilities', entity_id: this.id }), late,
        ]);
        this.types = r.frontend_stream_types ?? [];
      } catch { /* the picture stream needs no answer */ }
      if (signal.aborted) return;
      if (!this.connection.connected) return this.failed();
    }
    const rtc = this.types.includes('web_rtc') && 'RTCPeerConnection' in window;
    const hls = this.types.includes('hls');
    if (rtc) this.attempt('webrtc');
    if (hls && rtc) this.after(HEAD_START, () => { if (!this.shown) this.attempt('hls'); });
    else if (hls) this.attempt('hls');
    else if (!rtc) this.attempt('mjpeg');
  }

  // ── one way of playing ─────────────────────────────────────────────────────

  private attempt(kind: Kind) {
    if (this.tried.has(kind) || !this.run) return;
    this.tried.add(kind);
    const el = document.createElement(kind === 'mjpeg' ? 'img' : 'video');
    const a: Attempt = { kind, el, run: new AbortController(), audio: false };
    const { signal } = a.run;
    const fail = () => this.fail(a);
    const audio = () => { a.audio = true; if (this.shown === a) this.set({ hasAudio: true }); };
    this.attempts.push(a);
    el.setAttribute('aria-hidden', 'true');

    if (el instanceof HTMLVideoElement) {
      // As properties: the muted attribute alone does not count for autoplay.
      el.muted = true;
      el.autoplay = true;
      el.playsInline = true;
      el.addEventListener('loadeddata', () => { if (el.videoWidth) this.show(a); }, { signal });
      el.addEventListener('resize', () => { if (el.videoWidth && el.readyState >= 2) this.show(a); }, { signal });
      el.addEventListener('error', fail, { signal });
      el.addEventListener('playing', () => { if (this.shown === a && this.state.phase === 'blocked') this.set({ phase: 'live' }); }, { signal });
      for (const name of ['leavepictureinpicture', 'webkitpresentationmodechanged']) el.addEventListener(name, this.onVisible, { signal });
    } else {
      el.addEventListener('load', () => this.show(a), { signal });
      el.addEventListener('error', fail, { signal });
    }
    this.host.append(el);

    const connection = this.connection!;
    if (el instanceof HTMLVideoElement && kind === 'webrtc') {
      a.timer = window.setTimeout(fail, WEBRTC_FIRST_FRAME);
      playWebRtc(connection, this.id, el, signal, fail, audio).catch(fail);
    } else if (el instanceof HTMLVideoElement) {
      a.timer = window.setTimeout(fail, HLS_FIRST_FRAME);
      void (async () => {
        const [{ url }, { playHls }] = await Promise.all([
          connection.sendMessagePromise<{ url: string }>({ type: 'camera/stream', entity_id: this.id, format: 'hls' }),
          import('./hls'),
        ]);
        if (!signal.aborted) await playHls(el, absolute(this.source, url), signal, fail, audio);
      })().catch(fail);
    } else {
      a.timer = window.setTimeout(fail, MJPEG_FIRST_FRAME);
      el.src = cameraUrl(this.source, 'camera_proxy_stream', this.id);
    }
  }

  private end(a: Attempt) {
    if (a.run.signal.aborted) return;
    a.run.abort();
    window.clearTimeout(a.timer);
    this.attempts = this.attempts.filter((x) => x !== a);
    if (a.el instanceof HTMLVideoElement) {
      a.el.pause();
      a.el.srcObject = null;
      a.el.removeAttribute('src');
      a.el.load(); // gives the decoder back
    } else a.el.removeAttribute('src'); // else the request stays open
    a.el.remove();
  }

  private show(a: Attempt) {
    if (this.shown === a || a.run.signal.aborted || this.shown?.kind === 'webrtc') return;
    window.clearTimeout(a.timer);
    this.shown = a;
    const others = this.attempts.filter((x) => x !== a);
    for (const x of others) if (x.el instanceof HTMLVideoElement) x.el.muted = true;
    a.el.classList.add('is-on');
    this.release ??= stillsOf(this.source).hold(this.id);
    const { el } = a;
    const ratio = el instanceof HTMLVideoElement ? el.videoWidth / el.videoHeight : el.naturalWidth / el.naturalHeight;
    this.set({ phase: 'live', via: a.kind, hasAudio: a.audio, ratio: ratio || undefined });
    this.play(this.state.muted);
    // What was there goes once the new picture has faded in. A slow WebRTC may still take over from HLS.
    this.after(FADE, () => {
      this.thaw();
      for (const x of others) if (x.kind !== 'webrtc') this.end(x);
    });
    if (a.kind === 'webrtc') return this.guard(a);
    if (a.kind === 'mjpeg') for (const x of others) this.end(x);
    this.guard(a);
  }

  /** Playing can be refused: with sound, without a tap, or by a phone setting. */
  private play(muted: boolean) {
    const v = this.video;
    if (!v) return;
    v.muted = muted;
    v.play().catch((e: Error) => {
      if (v !== this.video || e.name !== 'NotAllowedError') return;
      if (!v.muted) { this.set({ muted: true }); this.play(true); } else this.set({ phase: 'blocked' });
    });
  }
  /** The Play button, when the browser wants a tap first. */
  resume() { this.play(this.state.muted); }

  /** A camera can go quiet without anything reporting an error. */
  private guard(a: Attempt) {
    window.clearInterval(this.watch);
    this.liveSince = Date.now();
    const v = this.video;
    if (!v) return;
    let at = v.currentTime;
    let moved = Date.now();
    this.watch = window.setInterval(() => {
      if (document.hidden || v.paused || v.currentTime !== at) { at = v.currentTime; moved = Date.now(); } else if (Date.now() - moved > FROZEN) this.fail(a);
    }, 3000);
  }

  private fail(a: Attempt) {
    if (a.run.signal.aborted || !this.run) return;
    const was = this.shown === a;
    if (was) this.freeze(a);
    this.end(a);
    if (was) this.shown = undefined;
    if (a.kind === 'webrtc' && !was && this.types.includes('hls') && !this.tried.has('hls')) return this.attempt('hls');
    if (this.shown || this.attempts.length) return;
    if (was) return this.failed(true);
    // As Home Assistant does: a camera that offers only WebRTC has no picture stream worth trying.
    if (a.kind !== 'mjpeg' && this.types.includes('hls')) return this.attempt('mjpeg');
    this.failed();
  }

  private failed(wasLive = false) {
    if (wasLive && Date.now() - this.liveSince > STEADY) this.retries = 0;
    const again = (wasLive || this.retries > 0) && this.retries < RETRY.length;
    const wait = RETRY[this.retries];
    this.stop();
    if (again || !this.connection?.connected) {
      this.set({ phase: 'reconnecting', via: undefined, hasAudio: false });
      if (!this.connection?.connected) return; // `ready` starts it
      this.retries++;
      this.run = new AbortController();
      this.after(wait, () => void this.start());
      return;
    }
    this.thaw();
    this.set({ phase: 'failed', via: undefined, hasAudio: false });
  }

  // ── the last frame, kept while a stream comes back ─────────────────────────

  private freeze(a: Attempt) {
    const { el } = a;
    const [w, h] = el instanceof HTMLVideoElement ? [el.videoWidth, el.videoHeight] : [el.naturalWidth, el.naturalHeight];
    if (!w) return;
    this.thaw();
    const c = document.createElement('canvas');
    c.width = w;
    c.height = h;
    try { c.getContext('2d')?.drawImage(el, 0, 0); } catch { return; }
    this.frozen = c;
    this.host.prepend(c);
  }
  private thaw() { this.frozen?.remove(); this.frozen = undefined; }

  // ── the page and the connection come and go ────────────────────────────────

  private pause = () => {
    window.clearTimeout(this.hideTimer);
    if (!this.run) return;
    if (this.shown) this.freeze(this.shown);
    this.stop();
    this.set({ phase: 'connecting', via: undefined, hasAudio: false });
  };

  private onVisible = () => {
    window.clearTimeout(this.hideTimer);
    if (!document.hidden) { if (!this.run && this.state.phase !== 'failed' && this.state.phase !== 'idle') { this.retries = 0; void this.start(); } return; }
    if (inPicture(this.shown?.el)) return;
    const early = this.ignoreHiddenUntil - Date.now();
    const wait = early > 0 ? early + 200 : inApp() ? 0 : HIDDEN_GRACE;
    if (wait) this.hideTimer = window.setTimeout(this.pause, wait); else this.pause();
  };

  /** A picture stream that ends says nothing: it would go on showing its last frame as live. */
  private onDrop = () => { if (this.shown?.kind === 'mjpeg') this.fail(this.shown); };

  private onReady = () => {
    // WebRTC does not run through Home Assistant and may well have carried on.
    if (this.shown && this.shown.kind !== 'mjpeg') return;
    if (document.hidden) return;
    this.retries = 0;
    void this.start();
  };
}
