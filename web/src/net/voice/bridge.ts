import { ProximityVoice, shellBlocksMic } from "./index.ts";
import { valid, type Listener, type Position, type Signal, type Transport, type VoicePort } from "./protocol.ts";

export const protocolVersion = 1;

type Chat = { k: "chat1"; seq: number; text: string; zone: string };
type Channel = "proximity" | "party";
type Routed = { k: "chat2"; channel: Channel; scope: string; seq: number; text: string; to: string };
type Line = { from: string; text: string; channel?: Channel; scope?: string };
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
type Access = { audio: Set<string>; text: Set<string> };
export function session(self: string, factory: (t: Transport) => VoicePort, now: () => number, access?: Access) {
  if (!id(self)) throw new TypeError("Invalid connection ID");
  let closed = false, last = -Infinity, zone = "", seq = 0, sent = -Infinity;
  let positions = new Map<string, Position>();
  const chat = new Map<string, { seq: number; at: number }>();
  let listener: Position | undefined;
  let party = "";
  let partyVoice = false;
  const participants = () => partyVoice ? members : positions;
  let members = new Set<string>();
  const blocked = new Set<string>();
  const muted = new Set<string>();
  const silenced = new Set<string>();
  // The player's setting. It outlives drops and suspends until they turn it off.
  let wanted = false, listened = false;
  const routed: Routed[] = [];
  function eligible(cid: string, channel: Channel, scope: string) {
    if (blocked.has(cid) || (access && !access.text.has(cid))) return false;
    if (channel === "party") return !!party && scope === party && members.has(cid);
    const p = positions.get(cid);
    return channel === "proximity" && scope === zone && !!listener && !!p &&
      Math.hypot(listener.x - p.x, listener.y - p.y, listener.z - p.z) < 24;
  }
  const outbound: (Chat | Signal)[] = [];
  const lines: Line[] = [];
  const fresh = () => !closed && now() - last < 1500;
  const transport: Transport = {
    cid: self,
    get status() { return fresh() ? "connected" : "closed"; },
    live: () => fresh() ? Array.from(participants().keys(), cid => ({ cid })) : [],
    event(signal) {
      if (fresh() && outbound.length < 32 && participants().has(signal.to)) outbound.push(signal);
    },
  };
  const voice = factory(transport);
  function switchVoice(partyMode: boolean) {
    voice.setMode("mute");
    voice.silence();
    for (const cid of participants().keys()) voice.allow(cid,false);
    for (let i = outbound.length - 1; i >= 0; i--) if (outbound[i].k === "voice1") outbound.splice(i,1);
    partyVoice = partyMode;
  }
  // Bring the live session back in line with the setting on every presence frame.
  function reconcile() {
    if (!wanted || closed) return;
    const { status, mode } = voice.snapshot();
    // A session that fell back to listening rejoins that way after a zone change or gap.
    if (status === "off") void (listened && voice.listen ? voice.listen() : voice.join());
    else if (!listened && ["policy-blocked", "denied", "no-input"].includes(status)) {
      // No usable mic: hearing others still works.
      listened = true;
      void voice.listen?.();
    } else if (status === "interrupted") voice.resume?.();
    else if (status === "ready" || status === "listening") {
      if (status === "ready" && mode !== "open") voice.setMode("open");
      for (const cid of participants().keys()) voice.allow(cid,
        !blocked.has(cid) && !silenced.has(cid) && (!access || access.audio.has(cid)));
    }
  }
  function leaveVoice() {
    for (let i = outbound.length - 1; i >= 0; i--) if (outbound[i].k === "voice1") outbound.splice(i, 1);
    voice.leave();
  }
  function reset() {
    last = -Infinity;
    // A lease loss must release live hardware as well as pending prompts.
    if (["ready","requesting","listening"].includes(voice.snapshot().status)) voice.leave();
    else {
      voice.setMode("mute");
      voice.silence();
    }
    switchVoice(false);
    positions.clear();
    members.clear();
    party = "";
    routed.length = 0;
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
    const roster = f.party;
    if (roster != null && (!id(roster.id) || !Array.isArray(roster.members) ||
        roster.members.length > 64 || !roster.members.every(id) || !roster.members.includes(self))) {
      reset();
      return false;
    }
    if (!fresh() || zone !== me.zone) reset();
    const group = new Set<string>(roster?.members);
    group.delete(self);
    for (const cid of chat.keys()) if (!next.has(cid) && !group.has(cid)) revoke(cid, false, true);
    if (partyVoice && party !== roster?.id) switchVoice(false);
    if (partyVoice) for (const cid of members) if (!group.has(cid)) revoke(cid,true,false);
    if (access) {
      for (const cid of chat.keys()) if (!access.text.has(cid)) revoke(cid,false,true);
      for (const cid of participants().keys()) if (!access.audio.has(cid)) revoke(cid,true,false);
      // Purge queued entries on removal even if access is restored before the next poll.
      for (let i = routed.length - 1; i >= 0; i--) {
        const packet = routed[i];
        if (!access.text.has(packet.to) || (packet.channel === "party" &&
            (roster?.id !== packet.scope || !group.has(packet.to)))) routed.splice(i, 1);
      }
    }
    members = group;
    party = roster?.id ?? "";
    listener = me;
    for (const cid of positions.keys()) if (!next.has(cid)) {
      revoke(cid, !partyVoice, !members.has(cid));
    }
    positions = next;
    zone = me.zone;
    last = now();
    reconcile();
    voice.update(f.listener as Listener, partyVoice ? new Map(Array.from(group, cid => [cid, me])) : next);
    return true;
  }
  return {
    frame,
    voiceChannel(channel: Channel) {
      if (!fresh() || (channel !== "proximity" && !(channel === "party" && party))) return false;
      if (partyVoice !== (channel === "party")) switchVoice(channel === "party");
      return true;
    },
    // Call straight from the player's button press so the browser allows audio.
    voiceOn(yes: boolean) {
      if (closed) return;
      wanted = yes === true;
      listened = false;
      voice.forget?.();
      if (!wanted) leaveVoice();
      else if (fresh()) {
        const { status } = voice.snapshot();
        if (status === "ready" || status === "listening") reconcile();
        else void voice.join();
      }
    },
    muteVoice(cid: string, yes: boolean) {
      if (closed || !id(cid)) return;
      if (yes) { silenced.add(cid); revoke(cid, true, false); }
      else if (yes === false) { silenced.delete(cid); reconcile(); }
    },
    muteText(cid: string, yes: boolean) {
      if (closed || !id(cid)) return;
      if (yes) {
        muted.add(cid);
        for (let i = lines.length - 1; i >= 0; i--) if (lines[i].from === cid) lines.splice(i, 1);
      } else if (yes === false) muted.delete(cid);
    },
    block(cid: string, yes: boolean) {
      if (closed || !id(cid)) return;
      if (yes) {
        blocked.add(cid);
        revoke(cid, true, true);
        for (let i = routed.length - 1; i >= 0; i--) if (routed[i].to === cid) routed.splice(i, 1);
      } else if (yes === false) blocked.delete(cid);
    },
    allowText(cid: string, yes: boolean) {
      if (!fresh() || blocked.has(cid) || (!positions.has(cid) && !members.has(cid))) return false;
      if (access && yes && !access.text.has(cid)) return false;
      if (yes !== true) revoke(cid, false, true);
      else if (!chat.has(cid)) chat.set(cid, { seq: 0, at: -Infinity });
      return true;
    },
    receive(from: string, json: string) {
      if (!fresh() || blocked.has(from) || (!positions.has(from) && !members.has(from))) return false;
      const e = parse(json, 65536);
      if ((!access || access.audio.has(from)) && participants().has(from) && valid(e, self) && (partyVoice ? e.party === party : e.party === undefined)) { voice.receive(from, e); return true; }
      const peer = chat.get(from);
      const direct = e?.k === "chat2";
      if (direct ? e.to !== self || !eligible(from, e.channel, e.scope)
                 : e?.k !== "chat1" || e.zone !== zone || !positions.has(from)) return false;
      if (!peer || muted.has(from) || !clean(e.text) ||
          !Number.isSafeInteger(e.seq) || e.seq <= peer.seq || now() - peer.at < 1000) return false;
      peer.seq = e.seq;
      peer.at = now();
      if (lines.length === 32) lines.shift();
      lines.push(direct ? { from, text: e.text, channel: e.channel, scope: e.scope } : { from, text: e.text });
      return true;
    },
    // Routed packets never enter the public room queue.
    send(channel: Channel, text: string) {
      if (!fresh() || !clean(text) || now() - sent < 1000 || routed.length) return false;
      const scope = channel === "party" ? party : zone;
      const ids = channel === "party" ? members : positions.keys();
      for (const to of ids) if (eligible(to, channel, scope))
        routed.push({ k: "chat2", channel, scope, seq: seq + 1, text, to });
      if (!routed.length) return false;
      seq++;
      sent = now();
      return true;
    },
    // Explicit public zone message. No private-chat guarantee over anonymous broadcast.
    say(text: string) {
      if (access || !fresh() || !clean(text) || now() - sent < 1000 || outbound.length >= 32) return false;
      sent = now();
      outbound.push({ k: "chat1", seq: ++seq, zone, text });
      return true;
    },
    poll() {
      if (!fresh() && !closed) reset();
      const queue = outbound.splice(0);
      const signals = queue.filter((e): e is Signal => e.k === "voice1" &&
        participants().has(e.to) && (!access || access.audio.has(e.to)));
      const snapshot = voice.snapshot();
      const channel = partyVoice ? "party" : "proximity";
      const contacts = Array.from(participants().keys(), cid => {
        const peer = snapshot.peers.find(p => p.cid === cid);
        return { cid, blocked:blocked.has(cid), muted:muted.has(cid), text:chat.has(cid),
          audio:!!peer, voiceMuted:silenced.has(cid), speaking:!!peer?.speaking, state:peer?.state ?? "off",
          canVoice:!access || access.audio.has(cid), canText:!access || access.text.has(cid) };
      });
      return JSON.stringify({
        state: { ...snapshot, voiceOn:wanted, channel, contacts, shellBlocksMic:shellBlocksMic(), hasParty:!!party, online:fresh(), privateSocket:!!access },
        events: queue.filter(e => e.k === "chat1"),
        direct: [...routed.splice(0).filter(e => eligible(e.to, e.channel, e.scope)),
          ...signals.map(e => partyVoice ? {...e, party} : e)],
        messages: lines.splice(0).filter(line => chat.has(line.from) &&
          (line.channel ? eligible(line.from, line.channel, line.scope!) : positions.has(line.from))),
      });
    },
    disconnect() { if (!closed) reset(); },
    dispose() {
      if (closed) return;
      closed = true;
      wanted = false;
      silenced.clear();
      blocked.clear();
      muted.clear();
      reset();
      voice.leave();
    },
  };
}

export function create(cid: string) {
  return session(cid, t => new ProximityVoice(t), () => performance.now());
}

// Authenticated socket mode. Only the host can refresh presence. Local render ticks,
// approvals and packets must never extend the lifetime of a stale roster.
export function privateSession(self: string, factory: (t: Transport) => VoicePort, now: () => number) {
  const access: Access = { audio: new Set(), text: new Set() };
  const s = session(self, factory, now, access);
  let sequence = 0;
  let ended = false;
  function dispose() {
    ended = true;
    access.audio.clear();
    access.text.clear();
    s.dispose();
  }
  function reject() {
    access.audio.clear();
    access.text.clear();
    s.disconnect();
    return false;
  }
  const list = (v: unknown): v is string[] => Array.isArray(v) && v.length <= 64 && v.every(id);
  return {
    // Deliberately no public say(), receive(), or client-controlled frame().
    voiceOn:s.voiceOn, muteVoice:s.muteVoice, voiceChannel:s.voiceChannel, allowText:s.allowText,
    muteText:s.muteText, block:s.block, send:s.send, poll:s.poll,
    dispose, disconnect:dispose,
    accept(raw: string, rightX: number, rightZ: number) {
      if (ended) return false;
      const e = parse(raw, 65536);
      if (e?.k === "end1") { dispose(); return true; }
      if (e?.k === "direct1") {
        const packet = e.packet;
        if (!id(e.from) || (packet?.k !== "chat2" && packet?.k !== "voice1")) return false;
        return s.receive(e.from,JSON.stringify(packet));
      }
      if (e?.k !== "roster1" || e.to !== self || !Number.isSafeInteger(e.seq) ||
          !list(e.audio) || !list(e.text) || !point(e.listener)) return reject();
      if (e.seq <= sequence) return false;
      sequence = e.seq;
      access.audio = new Set(e.audio);
      access.text = new Set(e.text);
      return s.frame(JSON.stringify({ connected:true, peers:e.peers, party:e.party,
        listener:{ ...e.listener, rightX, rightZ } }));
    },
  };
}

export function createPrivate(cid: string) {
  return privateSession(cid, t => new ProximityVoice(t), () => performance.now());
}
