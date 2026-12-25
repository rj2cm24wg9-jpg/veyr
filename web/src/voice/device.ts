// The browser's side of voice: the microphone, the calls and the speakers. Nothing is recorded or kept: the only
// things done with sound are sending it to a connected player, playing theirs, and measuring how loud it is.
import type { Link } from "./core";

// Public address lookup only, so two home networks can find each other. There is no relay server (that would cost
// money), so some pairs of networks will not connect.
const ICE: RTCConfiguration = { iceServers: [{ urls: ["stun:stun.cloudflare.com:3478", "stun:stun.l.google.com:19302"] }] };
const GATHER_MS = 2500;

let context: AudioContext | null = null;
let mic: MediaStreamTrack | null = null;
const senders = new Set<RTCRtpSender>();
/** measures the player's own microphone, so that "open" and "working" can be told apart; connected to no speaker */
let own: { source: MediaStreamAudioSourceNode; meter: AnalyserNode } | null = null;
let refusal = "";

let noSound = false;

/** Call from a press: browsers will not start sound before one. null where the device cannot start it at all. */
export function wake() {
  try {
    context ??= new AudioContext();
    noSound = false;
  } catch (e) {
    if (!noSound) console.warn(`[voice] sound: ${(e as Error)?.name}: ${(e as Error)?.message}`);
    noSound = true;
    return null;
  }
  if (context.state !== "running") void context.resume().catch(() => {});
  return context;
}
export const soundState = () => context?.state ?? (noSound ? "unavailable" : "not started");

export type MicResult = "on" | "denied" | "none" | "unsupported" | "failed";

/** \`askMs\` is for a host that answers by itself (the Xbox app): no answer by then is a failure, not a wait. */
export async function openMic(askMs?: number): Promise<MicResult> {
  if (mic?.readyState === "live") return "on";
  refusal = "";
  if (!navigator.mediaDevices?.getUserMedia) return "unsupported";
  try {
    const ask = navigator.mediaDevices.getUserMedia({ audio: { echoCancellation: true, noiseSuppression: true, autoGainControl: true } });
    let timer: ReturnType<typeof setTimeout> | undefined;
    const stream = await (askMs === undefined
      ? ask
      : Promise.race([ask, new Promise<null>((done) => (timer = setTimeout(done, askMs, null)))]).finally(() => clearTimeout(timer)));
    if (!stream) {
      // an answer that comes too late must not leave a microphone open
      void ask.then((late) => late.getTracks().forEach((t) => t.stop()), () => {});
      console.warn(`[voice] microphone: no answer in ${askMs} ms`);
      refusal = "no answer";
      return "failed";
    }
    mic = stream.getAudioTracks()[0] ?? null;
    if (!mic) return "none";
    for (const s of senders) void s.replaceTrack(mic).catch(() => {});
    listenToSelf(mic);
    return "on";
  } catch (e) {
    const name = (e as Error)?.name;
    refusal = name || "error";
    console.warn(`[voice] microphone: ${name}: ${(e as Error)?.message}`);
    return name === "NotAllowedError" || name === "SecurityError" ? "denied" : name === "NotFoundError" ? "none" : "failed";
  }
}

function listenToSelf(track: MediaStreamTrack) {
  own?.source.disconnect();
  own = null;
  if (typeof AudioContext === "undefined") return;
  try {
    const ctx = wake();
    if (!ctx) return;
    const source = ctx.createMediaStreamSource(new MediaStream([track]));
    const meter = ctx.createAnalyser();
    meter.fftSize = 256;
    source.connect(meter);
    own = { source, meter };
  } catch (e) {
    console.warn(`[voice] microphone meter: ${(e as Error)?.message}`);
  }
}

const rms = (meter: AnalyserNode) => {
  const data = new Uint8Array(meter.fftSize);
  meter.getByteTimeDomainData(data);
  let sum = 0;
  for (const x of data) sum += ((x - 128) / 128) ** 2;
  return Math.sqrt(sum / data.length);
};
/** how loud the player's own microphone is now, 0 when there is none */
export const micLevel = () => (own && micLive() ? rms(own.meter) : 0);
/** why the last try to open it failed, in the system's own word */
export const micRefusal = () => refusal;

/** Stops the track itself, so the device's recording light goes out. */
export function closeMic() {
  own?.source.disconnect();
  own = null;
  mic?.stop();
  mic = null;
  for (const s of senders) void s.replaceTrack(null).catch(() => {});
}
export const micLive = () => mic?.readyState === "live";
/** open, but the system is giving it no sound */
export const micSilent = () => micLive() && !!mic?.muted;

const gathered = (pc: RTCPeerConnection) =>
  new Promise<void>((done) => {
    if (pc.iceGatheringState === "complete") return done();
    const t = setTimeout(done, GATHER_MS);
    pc.addEventListener("icegatheringstatechange", () => {
      if (pc.iceGatheringState === "complete") {
        clearTimeout(t);
        done();
      }
    });
  });

export function createLink(): Link {
  const pc = new RTCPeerConnection(ICE);
  let gain: GainNode | null = null;
  let meter: AnalyserNode | null = null;
  let element: HTMLAudioElement | null = null;
  let sender: RTCRtpSender | null = null;
  let volume = 0;
  const data = new Uint8Array(256);

  pc.addEventListener("track", (e) => {
    const stream = new MediaStream([e.track]);
    const ctx = wake();
    if (!ctx) return;
    // Chrome only feeds a remote stream to the sound graph while an element is also holding it
    element = new Audio();
    element.muted = true;
    element.srcObject = stream;
    void element.play().catch(() => {});
    // the volume goes through a gain node because iPhones ignore an audio element's volume
    const source = ctx.createMediaStreamSource(stream);
    meter = ctx.createAnalyser();
    meter.fftSize = 256;
    gain = ctx.createGain();
    gain.gain.value = volume;
    source.connect(meter);
    meter.connect(gain);
    gain.connect(ctx.destination);
  });
  // one two-way audio line from the start: a microphone turned on later needs no new call
  const use = (t: RTCRtpTransceiver) => {
    t.direction = "sendrecv";
    sender = t.sender;
    senders.add(sender);
    if (mic) void sender.replaceTrack(mic).catch(() => {});
  };
  return {
    async offer() {
      use(pc.addTransceiver("audio"));
      await pc.setLocalDescription(await pc.createOffer());
      await gathered(pc);
      return pc.localDescription!.sdp;
    },
    async answer(sdp) {
      await pc.setRemoteDescription({ type: "offer", sdp });
      use(pc.getTransceivers()[0]);
      await pc.setLocalDescription(await pc.createAnswer());
      await gathered(pc);
      return pc.localDescription!.sdp;
    },
    accept: (sdp) => pc.setRemoteDescription({ type: "answer", sdp }),
    setVolume(v) {
      volume = v;
      if (gain && context) gain.gain.setTargetAtTime(v, context.currentTime, 0.1);
    },
    level() {
      if (!meter) return 0;
      meter.getByteTimeDomainData(data);
      let sum = 0;
      for (const x of data) sum += ((x - 128) / 128) ** 2;
      return Math.sqrt(sum / data.length);
    },
    state() {
      const s = pc.connectionState;
      return s === "connected" || s === "disconnected" ? s : s === "failed" || s === "closed" ? "failed" : "connecting";
    },
    // "host" alone means the address lookup was blocked; "srflx" means it worked and the two networks could not meet
    paths: () => [...new Set([...(pc.localDescription?.sdp ?? "").matchAll(/ typ (\w+)/g)].map((m) => m[1]))].join("+") || "none",
    close() {
      if (sender) senders.delete(sender);
      gain?.disconnect();
      if (element) element.srcObject = null;
      pc.close();
    },
  };
}
