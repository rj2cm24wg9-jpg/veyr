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
  k: "voice1"; to: string; id: string; op: "hello" | "offer" | "answer" | "bye"; sdp?: string;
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
