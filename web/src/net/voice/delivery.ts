import { valid, type Position } from "./protocol.ts";

// Server port only. Session handles and roster data come from the authenticated host,
// never from an event. A handle must be unique per connection and invalidated on logout.
export interface Principal {
  cid: string; world: string; party?: string; position: Position;
  expires: number; positionAt: number;
}
export interface Authority<H> {
  resolve(handle: H): Principal | undefined;
  lookup(world: string, cid: string): H | undefined;
  permitted(sender: H, recipient: H, kind: "voice1" | "chat2"): boolean;
  // Atomic per-sender quota. Charge text once per logical message, bound fanout separately.
  consume(sender: H, recipient: H, kind: "voice1" | "chat2", key: string): boolean;
  unicast(recipient: H, senderCid: string, packet: string): void;
}

export function nearby(a: Principal, b: Principal, now: number) {
  const p = a.position, q = b.position;
  return [a,b].every(r => r.positionAt <= now && now - r.positionAt < 1500) &&
    !!p.zone && p.zone === q.zone && Math.hypot(p.x-q.x,p.y-q.y,p.z-q.z) < 24;
}

export function deliver<H>(host: Authority<H>, sender: H, raw: string, now = Date.now()) {
  if (typeof raw !== "string" || raw.length > 65536) return false;
  const a = host.resolve(sender);
  if (!a || !(a.expires > now)) return false;
  let e;
  try { e = JSON.parse(raw); } catch { return false; }
  if (typeof e?.to !== "string" || !/^[a-zA-Z0-9_-]{1,96}$/.test(e.to) || e.to === a.cid) return false;
  const target = host.lookup(a.world, e.to);
  if (target === undefined) return false;
  const b = host.resolve(target);
  if (!b || b.cid !== e.to || b.world !== a.world || !(b.expires > now)) return false;
  const close = nearby(a,b,now);
  let packet, key;
  if (valid(e, b.cid)) {
    if (e.party === undefined ? !close : !a.party || a.party !== b.party || e.party !== a.party) return false;
    packet = { k:e.k, to:b.cid, op:e.op, party:e.party, id:e.id, sdp:e.sdp };
    key = e.id + ":" + e.op;
  } else {
    if (e.k !== "chat2" || typeof e.text !== "string" || !e.text.trim() || e.text.length > 240 ||
        /[\p{Cc}\p{Cf}\p{Zl}\p{Zp}]/u.test(e.text) || !Number.isSafeInteger(e.seq) || e.seq < 1) return false;
    if (e.channel === "party") {
      if (!a.party || a.party !== b.party || a.party !== e.scope) return false;
    } else if (e.channel !== "proximity" || !close || e.scope !== a.position.zone) return false;
    packet = { k:"chat2" as const, to:b.cid, seq:e.seq, channel:e.channel, scope:e.scope, text:e.text };
    key = String(e.seq);
  }
  if (!host.permitted(sender,target,packet.k) || !host.consume(sender,target,packet.k,key)) return false;
  host.unicast(target,a.cid,JSON.stringify(packet));
  return true;
}
