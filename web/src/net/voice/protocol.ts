export type Position = { x: number; y: number; z: number; zone: string };
export type Listener = Position & { rightX: number; rightZ: number };
// Voice is one On/Off setting. There is no push-to-talk.
export type Mode = "mute" | "open";

export function audible(mode: Mode, active: boolean) {
  return active && mode === "open";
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
  status: Status; mode: Mode; transmitting: boolean; speaking: boolean;
  peers: { cid: string; state: string; speaking: boolean }[];
};
export interface VoicePort {
  join(): Promise<void>;
  listen?(): Promise<void>;
  // Rejoin after a suspend or focus loss only. Never after a device or permission change.
  resume?(): void;
  forget?(): void;
  setMode(mode: Mode): void;
  allow(cid: string, yes: boolean): void;
  update(listener: Listener, positions: ReadonlyMap<string, Position>): void;
  receive(cid: string, value: unknown): void;
  snapshot(): VoiceState;
  silence(): void;
  leave(): void;
}

export function mixPeers(self: string, listener: Listener, positions: ReadonlyMap<string, Position>,
    allowed: Iterable<string>, live: readonly { cid: string }[], keep?: { has(cid: string): boolean },
    heard?: { has(cid: string): boolean }, tried?: { get(cid: string): number | undefined }) {
  const present = new Set(live.map(p => p.cid));
  const mixes: [string, ReturnType<typeof spatial>][] = [];
  for (const cid of allowed) {
    const pos = positions.get(cid);
    if (!pos || !present.has(cid) || cid === self) continue;
    const mix = spatial(listener, pos);
    if (mix.gain > 0) mixes.push([cid, mix]);
  }
  // The three nearest with voice on. A small bonus for existing links stops near ties churning calls.
  const rank = ([cid, mix]: typeof mixes[number]) => mix.gain + (keep?.has(cid) ? 0.1 : 0);
  // With `heard`, players who never answered only fill free slots, least recently tried first,
  // so nearby players with voice off cannot hold every slot.
  const known = ([cid]: typeof mixes[number]) => !heard || heard.has(cid) ? 1 : 0;
  const age = ([cid]: typeof mixes[number]) => tried?.get(cid) ?? 0;
  return new Map(mixes.sort((a, b) =>
    known(b) - known(a) || (known(a) ? 0 : age(a) - age(b)) || rank(b) - rank(a)).slice(0, 3));
}
