import { ProximityVoice } from "./index.ts";
import { valid, type Listener, type Position, type Signal, type Transport, type VoicePort } from "./protocol.ts";

type Chat = { k: "chat1"; seq: number; text: string; zone: string };
type Line = { from: string; text: string };
const id = (s: unknown): s is string => typeof s === "string" && /^[a-zA-Z0-9_-]{1,96}$/.test(s);
const clean = (s: unknown): s is string => typeof s === "string" && s.length <= 240 &&
  !!s.trim() && !/[\p{Cc}\p{Cf}\p{Zl}\p{Zp}]/u.test(s);
function point(p: any): p is Position {
  return !!p && id(p.zone) && [p.x, p.y, p.z].every(Number.isFinite);
}
function parse(s: string, limit: number) {
  if (typeof s !== "string" || s.length > limit) return null;
  try { return JSON.parse(s); } catch { return null; }
}

// A single session, one JSON string per crossing. Never call the engine from an async
// browser callback. The host drains outbox messages in its normal network tick.
export function session(self: string, factory: (t: Transport) => VoicePort, now: () => number) {
  if (!id(self)) throw new TypeError("Invalid connection ID");
  let closed = false, last = -Infinity, zone = "", seq = 0, sent = -Infinity;
  let positions = new Map<string, Position>();
  const chat = new Map<string, { seq: number; at: number }>();
  const outbound: (Chat | Signal)[] = [];
  const lines: Line[] = [];
  const fresh = () => !closed && now() - last < 1500;
  const transport: Transport = {
    cid: self,
    get status() { return fresh() ? "connected" : "closed"; },
    live: () => fresh() ? Array.from(positions.keys(), cid => ({ cid })) : [],
    event(signal) {
      if (fresh() && outbound.length < 32 && positions.has(signal.to)) outbound.push(signal);
    },
  };
  const voice = factory(transport);
  function reset() {
    last = -Infinity;
    // Cancel a pending permission request too. A late grant must stop its tracks.
    if (voice.snapshot().status === "requesting") voice.leave();
    else {
      voice.setMode("mute");
      voice.silence();
    }
    for (const cid of positions.keys()) voice.allow(cid, false);
    positions.clear();
    chat.clear();
    outbound.length = lines.length = 0;
  }
  function revoke(cid: string, audio: boolean, text: boolean) {
    if (text) {
      chat.delete(cid);
      for (let i = lines.length - 1; i >= 0; i--) {
        if (lines[i].from === cid) lines.splice(i, 1);
      }
    }
    if (audio) {
      voice.allow(cid, false);
      for (let i = outbound.length - 1; i >= 0; i--) {
        const e = outbound[i];
        if (e.k === "voice1" && e.to === cid && e.op !== "bye") outbound.splice(i, 1);
      }
    }
  }
  function frame(json: string) {
    if (closed) return false;
    const f = parse(json, 65536);
    const me = f?.listener;
    if (f?.connected !== true || !point(me) || !Number.isFinite(f.listener.rightX) ||
        !Number.isFinite(f.listener.rightZ) || !Array.isArray(f.peers) || f.peers.length > 64) {
      reset();
      return false;
    }
    const next = new Map<string, Position>();
    for (const peer of f.peers) {
      const p = peer as Position & { cid: string };
      if (!point(p) || !id(p.cid) || p.cid === self || next.has(p.cid) || p.zone !== me.zone) {
        reset();
        return false;
      }
      next.set(p.cid, p);
    }
    if (!fresh() || zone !== me.zone) reset();
    for (const cid of positions.keys()) if (!next.has(cid)) {
      revoke(cid, true, true);
    }
    positions = next;
    zone = me.zone;
    last = now();
    voice.update(f.listener as Listener, next);
    return true;
  }
  return {
    frame,
    join() { if (fresh()) void voice.join(); },
    mode(value: string) {
      if (fresh()) voice.setMode(value === "open" || value === "ptt" ? value : "mute");
    },
    hold(value: boolean) { if (!closed) voice.hold(fresh() && value === true); },
    approve(cid: string, audio: boolean, text: boolean) {
      if (!fresh() || !positions.has(cid)) return false;
      revoke(cid, audio !== true, text !== true);
      if (audio === true) voice.allow(cid, true);
      if (text === true && !chat.has(cid)) chat.set(cid, { seq: 0, at: -Infinity });
      return true;
    },
    receive(from: string, json: string) {
      if (!fresh() || !positions.has(from)) return false;
      const e = parse(json, 65536);
      if (valid(e, self)) { voice.receive(from, e); return true; }
      const peer = chat.get(from);
      if (!peer || e?.k !== "chat1" || e.zone !== zone || !clean(e.text) ||
          !Number.isSafeInteger(e.seq) || e.seq <= peer.seq || now() - peer.at < 1000) return false;
      peer.seq = e.seq;
      peer.at = now();
      if (lines.length === 32) lines.shift();
      lines.push({ from, text: e.text });
      return true;
    },
    // Explicit public zone message. No private-chat guarantee over anonymous broadcast.
    say(text: string) {
      if (!fresh() || !clean(text) || now() - sent < 1000 || outbound.length >= 32) return false;
      sent = now();
      outbound.push({ k: "chat1", seq: ++seq, zone, text });
      return true;
    },
    poll() {
      if (!fresh() && !closed) reset();
      return JSON.stringify({
        state: voice.snapshot(),
        events: outbound.splice(0).filter(e => e.k === "chat1" || positions.has(e.to)),
        messages: lines.splice(0).filter(line => chat.has(line.from)),
      });
    },
    disconnect() { if (!closed) reset(); },
    leaveVoice() {
      if (closed) return;
      for (let i = outbound.length - 1; i >= 0; i--) if (outbound[i].k === "voice1") outbound.splice(i, 1);
      voice.leave();
    },
    dispose() {
      if (closed) return;
      closed = true;
      reset();
      voice.leave();
    },
  };
}

export function create(cid: string) {
  return session(cid, t => new ProximityVoice(t), () => performance.now());
}
