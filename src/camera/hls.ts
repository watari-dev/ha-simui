// A small reader for the one kind of HLS Home Assistant makes: a single rendition in fMP4,
// with one-second parts when low latency is on. It is about 1.5 KB; hls.js is 120 KB.
// Anything it did not expect throws, and the caller starts again or uses something else.

type AnyMediaSource = typeof MediaSource;
const mediaSource = (): AnyMediaSource | undefined =>
  (window as unknown as { ManagedMediaSource?: AnyMediaSource }).ManagedMediaSource ?? window.MediaSource;

interface Segment { parts: boolean[]; full: boolean } // parts: is it independent?
interface Playlist {
  segments: Map<number, Segment>;
  first: number;
  /** The server holds a request until there is news. */
  blocking: boolean;
  /** Changes when the camera's stream was restarted. */
  run: string;
  /** Seconds to stay behind the newest frame. */
  behind: number;
}

export function parsePlaylist(text: string): Playlist {
  const segments = new Map<number, Segment>();
  for (const line of text.split('\n')) {
    const m = !line.startsWith('#EXT-X-PRELOAD-HINT') && /segment\/(\d+)(?:\.(\d+))?\.m4s/.exec(line);
    if (!m) continue;
    const s = segments.get(+m[1]) ?? { parts: [], full: false };
    if (m[2] === undefined) s.full = true; else s.parts[+m[2]] = line.includes('INDEPENDENT=YES');
    segments.set(+m[1], s);
  }
  const num = (re: RegExp) => Number(re.exec(text)?.[1] ?? 0);
  const part = num(/PART-TARGET=([\d.]+)/);
  return {
    segments,
    first: Math.min(...segments.keys()),
    blocking: text.includes('CAN-BLOCK-RELOAD=YES'),
    run: `${num(/DISCONTINUITY-SEQUENCE:(\d+)/) + (text.match(/^#EXT-X-DISCONTINUITY$/gm)?.length ?? 0)}`,
    behind: part ? part * 3 : num(/TARGETDURATION:(\d+)/) * 1.5 || 6,
  };
}

/** Where to begin: one part before the newest one that can stand alone, else the newest whole segment. */
export function startAt({ segments }: Playlist): [segment: number, part: number] {
  let at: [number, number] = [-1, 0];
  for (const [n, s] of segments) {
    const i = s.parts.lastIndexOf(true);
    if (i >= 0) at = [n, i];
    else if (s.full && !s.parts.length) at = [n, 0];
  }
  const [n, i] = at;
  if (i > 0) { // an earlier part that also starts with a whole frame gives something to play at once
    const before = segments.get(n)!.parts.lastIndexOf(true, i - 1);
    if (before >= 0 && i - before <= 2) return [n, before];
  }
  return at;
}

const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));

export async function playHls(video: HTMLVideoElement, master: string, signal: AbortSignal, fail: () => void, onAudio: () => void): Promise<void> {
  const MS = mediaSource();
  if (!MS) {
    if (!video.canPlayType('application/vnd.apple.mpegurl')) throw new Error('no player');
    video.src = master;
    onAudio();
    return;
  }

  /** A short network hiccup is not the end; an answer that says no is. */
  const get = async (url: string | URL): Promise<Response> => {
    for (let tries = 0; ; tries++) {
      let r: Response | undefined;
      try { r = await fetch(url, { signal }); } catch (e) { if (signal.aborted || tries > 1) throw e; }
      if (r?.ok) return r;
      if (r && (r.status < 500 || tries > 1)) throw new Error(`answer ${r.status}`);
      await sleep(600);
      signal.throwIfAborted();
    }
  };

  const head = await (await get(master)).text();
  const codecs = /CODECS="([^"]+)"/.exec(head)?.[1];
  const child = /^[^#\s].*$/m.exec(head)?.[0];
  const mime = `video/mp4; codecs="${codecs}"`;
  if (!codecs || !child || !MS.isTypeSupported(mime)) throw new Error('unsupported');
  const base = new URL(child, master);

  const source = new MS();
  video.disableRemotePlayback = true; // the managed kind on Apple devices insists
  const address = URL.createObjectURL(source);
  const opened = new Promise((r) => source.addEventListener('sourceopen', r, { once: true, signal }));
  signal.addEventListener('abort', () => URL.revokeObjectURL(address), { once: true });
  video.src = address;
  await opened;
  URL.revokeObjectURL(address);
  signal.throwIfAborted();
  const buffer = source.addSourceBuffer(mime);

  const change = (act: () => void) => new Promise<void>((ok, no) => {
    const done = (e: Event) => {
      buffer.removeEventListener('updateend', done);
      buffer.removeEventListener('error', done);
      if (e.type === 'error') no(new Error('buffer')); else ok();
    };
    buffer.addEventListener('updateend', done);
    buffer.addEventListener('error', done);
    try { act(); } catch (e) { done(new Event('updateend')); no(e); }
  });
  const trim = async (keep: number) => {
    if (video.buffered.length && video.currentTime - video.buffered.start(0) > keep) await change(() => buffer.remove(0, video.currentTime - keep));
  };
  const append = async (path: string) => {
    const data = await (await get(new URL(path, base))).arrayBuffer();
    signal.throwIfAborted();
    try { await change(() => buffer.appendBuffer(data)); } catch (e) {
      if ((e as Error).name !== 'QuotaExceededError') throw e;
      await trim(2);
      await change(() => buffer.appendBuffer(data));
    }
  };

  await append('init.mp4');
  if (/mp4a|opus|ac-3|ec-3|flac/i.test(codecs)) onAudio();

  const loop = async () => {
    let segment = -1;
    let part = 0;
    let blocking = false;
    let run: string | undefined;
    let started = false;
    for (;;) {
      const url = new URL(base);
      if (segment >= 0 && blocking) { url.searchParams.set('_HLS_msn', `${segment}`); url.searchParams.set('_HLS_part', `${part}`); }
      const list = parsePlaylist(await (await get(url)).text());
      signal.throwIfAborted();
      blocking = list.blocking;
      if (run !== undefined && run !== list.run) throw new Error('restarted'); // new timeline, perhaps a new format
      run = list.run;

      // Fallen off the end of the list (a sleeping tab): join again at the newest part.
      if (segment < 0 || segment < list.first) [segment, part] = startAt(list);
      let got = false;
      for (let s = list.segments.get(segment); s; s = list.segments.get(segment)) {
        if (s.parts.length) for (; part < s.parts.length; part++) { await append(`segment/${segment}.${part}.m4s`); got = true; }
        else if (s.full) { await append(`segment/${segment}.m4s`); got = true; }
        if (!s.full) break;
        segment++;
        part = 0;
      }

      const ranges = video.buffered;
      if (ranges.length) {
        const last = ranges.length - 1;
        const from = ranges.start(last);
        const end = ranges.end(last);
        const lag = end - video.currentTime;
        if (!started) { started = true; video.currentTime = from; }
        else if (video.currentTime < from || lag > list.behind + 8) video.currentTime = Math.max(from, end - list.behind / 2);
        video.playbackRate = lag > list.behind + 1 ? 1.08 : 1; // drift back to live without a jump
        await trim(30);
      }
      if (!got) await sleep(blocking ? 200 : 1000);
      signal.throwIfAborted();
    }
  };
  loop().catch(() => { if (!signal.aborted) fail(); });
}
