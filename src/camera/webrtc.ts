// Live video straight from the camera (or go2rtc), set up through Home Assistant's socket.

import type { Connection } from 'home-assistant-js-websocket';

const ANSWER = 20_000;
const CONNECT = 30_000;
const FIRST_FRAME = 10_000;
const DROP_GRACE = 5_000;

type OfferEvent =
  | { type: 'session'; session_id: string }
  | { type: 'answer'; answer: string }
  | { type: 'candidate'; candidate: RTCIceCandidateInit }
  | { type: 'error'; code: string; message: string };

/** Plays into `video` until `signal` aborts. `fail` is called at most when it can't go on. */
export async function playWebRtc(
  connection: Connection, entity_id: string, video: HTMLVideoElement, signal: AbortSignal, fail: () => void, onAudio: () => void,
): Promise<void> {
  const config = await connection.sendMessagePromise<{ configuration: RTCConfiguration; dataChannel?: string }>({
    type: 'camera/webrtc/get_client_config', entity_id,
  });
  if (signal.aborted) return;

  const pc = new RTCPeerConnection(config.configuration);
  const stream = new MediaStream();
  const waiting: RTCIceCandidate[] = [];
  let session: string | undefined;
  let timer: number | undefined;
  let unsubscribe: Promise<() => unknown> | undefined;
  // Command numbers start again after a reconnect. Unsubscribing an old one would end somebody else's.
  let same = true;
  const onDrop = () => { same = false; };
  const limit = (ms: number) => { window.clearTimeout(timer); timer = window.setTimeout(fail, ms); };

  connection.addEventListener('disconnected', onDrop);
  signal.addEventListener('abort', () => {
    window.clearTimeout(timer);
    pc.onicecandidate = pc.oniceconnectionstatechange = pc.ontrack = null;
    for (const t of stream.getTracks()) { t.onunmute = null; t.stop(); }
    pc.close();
    void unsubscribe?.then((off) => (same ? off() : undefined)).catch(() => {}).finally(() => connection.removeEventListener('disconnected', onDrop));
    if (!unsubscribe) connection.removeEventListener('disconnected', onDrop);
  }, { once: true });

  if (config.dataChannel) pc.createDataChannel(config.dataChannel); // some cameras refuse an offer without it
  // Ask for sound from the start, so turning it on later needs no new connection.
  pc.addTransceiver('audio', { direction: 'recvonly' });
  pc.addTransceiver('video', { direction: 'recvonly' });

  const send = (c: RTCIceCandidate) => {
    if (same) connection.sendMessagePromise({ type: 'camera/webrtc/candidate', entity_id, session_id: session, candidate: c.toJSON() }).catch(() => {});
  };
  pc.onicecandidate = ({ candidate }) => {
    if (!candidate?.candidate) return;
    if (session) send(candidate); else waiting.push(candidate);
  };
  pc.ontrack = ({ track }) => {
    stream.addTrack(track);
    if (track.kind === 'audio') { // it comes even from a silent camera; it unmutes when there is sound
      if (track.muted) track.onunmute = onAudio; else onAudio();
    }
    if (video.srcObject !== stream) video.srcObject = stream;
  };
  pc.oniceconnectionstatechange = () => {
    const s = pc.iceConnectionState;
    if (s === 'failed') fail();
    else if (s === 'disconnected') limit(DROP_GRACE);
    else if (s === 'connected' || s === 'completed') {
      window.clearTimeout(timer);
      if (!video.videoWidth) limit(FIRST_FRAME); // connected, but in a format this browser can't show
    }
  };
  video.addEventListener('loadeddata', () => { if (pc.iceConnectionState !== 'disconnected') window.clearTimeout(timer); }, { signal });

  const offer = await pc.createOffer();
  if (signal.aborted) return;
  await pc.setLocalDescription(offer);
  if (signal.aborted) return;

  limit(ANSWER);
  const onEvent = async (e: OfferEvent) => {
    if (signal.aborted) return;
    if (e.type === 'session') { session = e.session_id; waiting.splice(0).forEach(send); }
    else if (e.type === 'answer') { limit(CONNECT); await pc.setRemoteDescription({ type: 'answer', sdp: e.answer }); }
    else if (e.type === 'candidate') {
      const c = e.candidate;
      await pc.addIceCandidate(c.sdpMid == null && c.sdpMLineIndex == null ? { ...c, sdpMid: '0' } : c);
    } else fail();
  };
  unsubscribe = connection.subscribeMessage<OfferEvent>(
    (e) => { onEvent(e).catch(() => { if (e.type === 'answer') fail(); }); },
    { type: 'camera/webrtc/offer', entity_id, offer: pc.localDescription?.sdp ?? offer.sdp },
    { resubscribe: false }, // an old offer is worthless after a reconnect
  );
  await unsubscribe;
}
