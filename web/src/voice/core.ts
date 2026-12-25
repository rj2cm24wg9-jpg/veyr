// Proximity voice: who is connected to whom, and how loud. No browser objects here, so it can be tested in Node.
// Audio goes directly between the two players (WebRTC). The room only carries the messages that set a call up.
import type { Bundle, Ev } from "../net/room";
import type { RoomVoice, VoiceRoom } from "./tap";

/** Game metres. Full volume up to NEAR, silent from FAR. A call is set up inside JOIN and dropped beyond DROP. */
export const NEAR = 6, FAR = 30, JOIN = 36, DROP = 48;
const ANNOUNCE_MS = 4000;
/** nothing heard of a player's voice for this long: they are gone */
const STALE_MS = 13_000;
const RETRY_MS = 8000;
const MAX_SDP = 20_000;
/** a speaker's mark stays through the gaps between words */
const SPEAK_HOLD_MS = 600;

export function loudness(d: number) {
  if (!(d >= 0)) return 0;
  if (d <= NEAR) return 1;
  if (d >= FAR) return 0;
  const left = (FAR - d) / (FAR - NEAR);
  return left * left;
}

/** Whether the microphone's sound leaves this device: only with voice chat on and a microphone open. */
export const transmits = (s: { on: boolean; mic: boolean }) => s.on && s.mic;

/** One call with one other player. The browser's version is link.ts. */
export type Link = {
  offer(): Promise<string>;
  answer(offer: string): Promise<string>;
  accept(answer: string): Promise<void>;
  setVolume(v: number): void;
  level(): number;
  /** the call has broken and will not come back */
  failed(): boolean;
  close(): void;
};

type Spot = { x: number; z: number; zone: string };
type Other = { voice: number; link: Link | null; call: number; tried: number; muted: boolean; loud: number };

const spot = (s: unknown): Spot | null => {
  const v = s as { x?: unknown; z?: unknown; zn?: unknown } | null;
  return v && typeof v.x === "number" && typeof v.z === "number" ? { x: v.x, z: v.z, zone: String(v.zn ?? "") } : null;
};

export class Proximity implements RoomVoice {
  on = false;
  private me: Spot | null = null;
  private spots = new Map<string, Spot>();
  private others = new Map<string, Other>();
  private announced = -Infinity;
  private calls = 0;

  readonly room: VoiceRoom;
  private make: () => Link;
  private clock: () => number;

  constructor(room: VoiceRoom, make: () => Link, clock: () => number) {
    this.room = room;
    this.make = make;
    this.clock = clock;
  }

  setOn(on: boolean) {
    if (on === this.on) return;
    this.on = on;
    this.announced = -Infinity;
    if (!on) {
      this.room.event({ k: "vc", t: "off" }, true);
      for (const o of this.others.values()) this.hangUp(o);
    } else this.tick();
  }

  sent(b: Bundle) {
    this.me = spot(b.s) ?? this.me;
    this.tick();
  }

  heard(b: Bundle): Bundle {
    const at = spot(b.s);
    if (at) this.spots.set(b.c, at);
    if (!b.ev?.some((e) => e.k === "vc")) return b;
    for (const e of b.ev) if (e.k === "vc") this.message(b.c, e);
    return { ...b, ev: b.ev.filter((e) => e.k !== "vc") };
  }

  left() {
    for (const o of this.others.values()) this.hangUp(o);
    this.others.clear();
    this.on = false;
  }

  private other(cid: string) {
    let o = this.others.get(cid);
    if (!o) this.others.set(cid, (o = { voice: -Infinity, link: null, call: 0, tried: -Infinity, muted: false, loud: -Infinity }));
    return o;
  }

  private hangUp(o: Other) {
    o.link?.close();
    o.link = null;
  }

  private distance(cid: string) {
    const a = this.me, b = this.spots.get(cid);
    return a && b && a.zone === b.zone ? Math.hypot(a.x - b.x, a.z - b.z) : Infinity;
  }

  private message(from: string, e: Ev) {
    const t = e.t;
    if (t === "off") {
      const o = this.others.get(from);
      if (o) {
        o.voice = -Infinity;
        this.hangUp(o);
      }
      return;
    }
    if (t === "on") {
      const o = this.other(from);
      const fresh = this.clock() - o.voice > STALE_MS;
      o.voice = this.clock();
      // tell a newcomer at once rather than at the next announcement
      if (fresh && this.on) this.announced = -Infinity;
      return;
    }
    // a voice that is off answers nothing: nobody can open a call to someone who has not turned it on
    if (!this.on || e.to !== this.room.cid || typeof e.sdp !== "string" || e.sdp.length > MAX_SDP) return;
    const o = this.other(from);
    o.voice = this.clock();
    const call = Number(e.n) || 0;
    if (t === "offer" && this.distance(from) <= DROP) {
      this.hangUp(o);
      const link = (o.link = this.make());
      o.call = call;
      link.answer(e.sdp).then(
        (sdp) => o.link === link && this.room.event({ k: "vc", t: "answer", to: from, n: call, sdp }, true),
        () => this.drop(o, link),
      );
    } else if (t === "answer" && o.link && o.call === call) {
      const link = o.link;
      link.accept(e.sdp).catch(() => this.drop(o, link));
    }
  }

  private drop(o: Other, link: Link) {
    if (o.link === link) this.hangUp(o);
  }

  /** Called with every bundle sent (several times a second), and by the page's own timer. */
  tick() {
    if (!this.on) return;
    const now = this.clock();
    if (now - this.announced >= ANNOUNCE_MS) {
      this.announced = now;
      this.room.event({ k: "vc", t: "on" });
    }
    for (const [cid, o] of this.others) {
      if (!this.room.peers.has(cid)) {
        this.hangUp(o);
        this.others.delete(cid);
        this.spots.delete(cid);
        continue;
      }
      const d = this.distance(cid);
      if (o.link && (now - o.voice > STALE_MS || d > DROP || o.link.failed())) this.hangUp(o);
      // one side calls, so that two calls never cross
      if (!o.link && this.room.cid < cid && now - o.voice <= STALE_MS && d <= JOIN && now - o.tried >= RETRY_MS) this.call(cid, o);
      o.link?.setVolume(o.muted ? 0 : loudness(d));
    }
  }

  private call(cid: string, o: Other) {
    o.tried = this.clock();
    const link = (o.link = this.make());
    const call = (o.call = ++this.calls);
    link.offer().then(
      (sdp) => o.link === link && this.room.event({ k: "vc", t: "offer", to: cid, n: call, sdp }, true),
      () => this.drop(o, link),
    );
  }

  setMuted(cid: string, muted: boolean) {
    this.other(cid).muted = muted;
    this.tick();
  }

  /** Everyone in the world with voice on, nearest first. */
  list() {
    const now = this.clock();
    return [...this.others]
      .filter(([cid, o]) => now - o.voice <= STALE_MS && this.room.peers.has(cid))
      .map(([cid, o]) => {
        const d = this.distance(cid);
        const volume = o.link && !o.muted ? loudness(d) : 0;
        if (volume > 0 && o.link!.level() > 0.02) o.loud = now;
        return { cid, name: this.room.peers.get(cid)!.name, distance: d, muted: o.muted, connected: !!o.link, speaking: volume > 0 && now - o.loud <= SPEAK_HOLD_MS };
      })
      .sort((a, b) => a.distance - b.distance);
  }
}
