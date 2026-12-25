export type Position = { x: number; y: number; z: number; zone: string };
export type Listener = Position & { rightX: number; rightZ: number };
export type Mode = "mute" | "ptt" | "open";

export function audible(mode: Mode, held: boolean, active: boolean) {
  return active && (mode === "open" || (mode === "ptt" && held));
}

// Full within 2 metres, smooth fade to silence at 24 m. Use camera right, not avatar facing.
export function spatial(a: Listener, b: Position) {
  const x = b.x - a.x, z = b.z - a.z;
  const d = Math.hypot(x, b.y - a.y, z);
  const scale = Math.hypot(a.rightX, a.rightZ);
  if (!a.zone || a.zone !== b.zone || !(d < 24) || !Number.isFinite(scale))
    return { gain: 0, pan: 0 };
  const t = Math.max(0, (d - 2) / 22);
  const pan = d && scale ? (x * a.rightX + z * a.rightZ) / (d * scale) : 0;
  return { gain: 1 - t * t * (3 - 2 * t), pan: Math.max(-1, Math.min(1, pan)) };
}

export type Signal = {
  k: "voice1"; party?: string; to: string; id: string; op: "hello" | "offer" | "answer" | "bye"; sdp?: string;
};

// Caller must additionally check Bundle.c against Room.live and explicit peer consent.
// No trickle ICE. One bounded audio description per offer/answer, including gathered candidates.
export function valid(e: unknown, self: string): e is Signal {
  if (!e || typeof e !== "object") return false;
  const v = e as Signal;
  if (v.k !== "voice1" || v.to !== self || typeof v.id !== "string" || !/^[a-f0-9]{32}$/.test(v.id)) return false;
  if (v.op === "hello" || v.op === "bye") return v.sdp === undefined;
  return (v.op === "offer" || v.op === "answer") && typeof v.sdp === "string" &&
    v.sdp.length <= 32768 && v.sdp.startsWith("v=0\r\n") && !v.sdp.includes("\0") &&
    v.sdp.match(/^m=/gm)?.length === 1 && /^m=audio [1-9]\d* UDP\/TLS\/RTP\/SAVPF /m.test(v.sdp) &&
    /^a=fingerprint:sha-256 /mi.test(v.sdp);
}

// Structural ports. Neither engine nor browser types cross this boundary.
export type Status = "listening" | "policy-blocked" | "no-input" | "device-busy" | "off" | "requesting" | "ready" | "unsupported" | "denied" | "unavailable" | "interrupted";
export interface Transport {
  readonly cid: string;
  readonly status: "connecting" | "connected" | "closed";
  live(): readonly { cid: string }[];
  event(signal: Signal): void;
}
export type VoiceState = {
  status: Status; mode: Mode; pttHeld?: boolean; transmitting: boolean; speaking: boolean;
  peers: { cid: string; state: string; speaking: boolean }[];
};
export interface VoicePort {
  join(): Promise<void>;
  listen?(): Promise<void>;
  setMode(mode: Mode): void;
  hold(down: boolean): void;
  allow(cid: string, yes: boolean): void;
  update(listener: Listener, positions: ReadonlyMap<string, Position>): void;
  receive(cid: string, value: unknown): void;
  snapshot(): VoiceState;
  silence(): void;
  leave(): void;
}

export function mixPeers(self: string, listener: Listener, positions: ReadonlyMap<string, Position>,
    allowed: Iterable<string>, live: readonly { cid: string }[]) {
  const present = new Set(live.map(p => p.cid));
  const mixes = new Map<string, ReturnType<typeof spatial>>();
  for (const cid of allowed) {
    const pos = positions.get(cid);
    if (!pos || !present.has(cid) || cid === self) continue;
    const mix = spatial(listener, pos);
    if (mix.gain > 0) mixes.set(cid, mix);
    if (mixes.size === 3) break;
  }
  return mixes;
}
