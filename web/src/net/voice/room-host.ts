// Single authoritative room, server only. The host authenticates a socket BEFORE attach.
// Never expose these methods as client-selected RPCs or use public presence for resolve.
import { deliver, nearby, type Authority, type Principal } from "./delivery.ts";

type Kind = "voice1" | "chat2";
type Binding<H> = Pick<Authority<H>, "resolve" | "permitted">;

function limits() {
  const recent = new Map<string, number>();
  let textSeq = 0, textAt = -Infinity;
  const recipients = new Set<string>();
  return (cid: string, kind: Kind, key: string, now: number) => {
    if (kind === "chat2") {
      const seq = Number(key);
      if (seq < textSeq) return false;
      if (seq > textSeq) {
        if (now - textAt < 1000) return false;
        textSeq = seq;
        textAt = now;
        recipients.clear();
      }
      // Same logical message may reach multiple recipients in the same burst.
      if (now - textAt >= 1000 || recipients.has(cid) || recipients.size >= 63) return false;
      recipients.add(cid);
      return true;
    }
    let burst = 0;
    for (const [id, at] of recent) {
      if (now - at >= 30000) recent.delete(id);
      else if (now - at < 1000) burst++;
    }
    const id = cid + ":" + key;
    if (burst >= 12 || recent.size >= 128 || recent.has(id)) return false;
    recent.set(id, now);
    return true;
  };
}

function position({ position: { x,y,z,zone } }: Principal) { return { x,y,z,zone }; }

export function privateRoom<H extends object>(world: string, binding: Binding<H>, clock = Date.now) {
  type Socket = {
    handle: H; cid: string; seq: number; consume: ReturnType<typeof limits>;
    send: (payload: string) => void;
  };
  const sockets = new Map<string, Socket>();
  // A delayed packet must never be delivered to a replacement socket. Connection
  // IDs are single-use while any sender from this room can still be connected.
  const retired = new Set<string>();
  const handles = new WeakSet<H>();

  function resolve(s: Socket, now: number) {
    if (sockets.get(s.cid) !== s) return;
    const r = binding.resolve(s.handle);
    if (r && r.cid === s.cid && r.world === world && r.expires > now) return r;
  }
  function permitted(a: Socket, b: Socket, kind: Kind) {
    return binding.permitted(a.handle,b.handle,kind) && binding.permitted(b.handle,a.handle,kind);
  }
  function end(s: Socket) {
    if (sockets.get(s.cid) !== s) return;
    sockets.delete(s.cid);
    if (sockets.size) retired.add(s.cid);
    else retired.clear();
    try { s.send('{"k":"end1"}'); } catch { /* already offline */ }
  }
  function write(s: Socket, data: unknown) {
    try { s.send(JSON.stringify(data)); } catch { end(s); }
  }

  // Run at 5–10 Hz and immediately on any revocation. No positions for distant party peers.
  function refresh() {
    const now = clock();
    const live = new Map<Socket, Principal>();
    for (const s of sockets.values()) {
      const p = resolve(s,now);
      if (p) live.set(s,p);
      else end(s);
    }
    for (const [s,a] of live) {
      const peers = [], members = [s.cid], audio = [], text = [];
      for (const [other,b] of live) {
        if (s === other) continue;
        const close = nearby(a,b,now);
        const party = a.party && a.party === b.party;
        if (!close && !party) continue;
        const voice = permitted(s,other,"voice1");
        const chat = permitted(s,other,"chat2");
        if (!voice && !chat) continue;
        if (voice) audio.push(other.cid);
        if (chat) text.push(other.cid);
        if (close) peers.push({ cid: other.cid, ...position(b) });
        if (party) members.push(other.cid);
      }
      write(s, { k:"roster1", to:s.cid, seq:++s.seq, listener:position(a), peers,
        party:a.party ? { id:a.party, members } : undefined, audio, text });
    }
  }

  function attach(handle: H, send: Socket["send"]) {
    const p = binding.resolve(handle);
    if (!p || typeof p.cid !== "string" || !/^[a-zA-Z0-9_-]{1,96}$/.test(p.cid) || retired.has(p.cid) || p.world !== world || !(p.expires > clock()) ||
        handles.has(handle) || sockets.has(p.cid) || sockets.size >= 64)
      throw new Error("Unavailable communications session");
    const s: Socket = { handle, cid:p.cid, seq:0, consume:limits(), send };
    sockets.set(s.cid,s);
    handles.add(handle);
    return {
      close() { end(s); },
      receive(raw: string) {
        const now = clock();
        if (!resolve(s,now)) { end(s); return false; }
        return deliver<Socket>({
          resolve: socket => resolve(socket,now),
          lookup: (_,cid) => sockets.get(cid),
          permitted,
          consume: (a,b,kind,key) => a.consume(b.cid,kind,key,now),
          unicast: (b,from,packet) => write(b,{ k:"direct1", from, packet:JSON.parse(packet) }),
        },s,raw,now);
      },
    };
  }
  return { attach, refresh };
}
