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
/** a call that keeps failing is retried less and less often, but never given up */
const RETRY_MAX_MS = 60_000;
/** not connected this long after it was set up: there is no path, or the answer was lost */
export const CONNECT_MS = 15_000;
/** a connected call may drop out this long before it is made afresh */
const DOWN_MS = 10_000;
/** the page was not run for this long (console suspend, locked phone): every call is made afresh */
export const GAP_MS = 10_000;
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

export type LinkState = "connecting" | "connected" | "disconnected" | "failed";

/** What this player has chosen about another, kept by character so that it outlasts rejoining and reloading. */
export type Choice = "mute" | "block";
export type Choices = { get(id: string): Choice | undefined; set(id: string, choice: Choice | null): void };
export function createChoices(store?: { getItem(k: string): string | null; setItem(k: string, v: string): void }, key = "veyrmarch.voice.players"): Choices {
  let kept: [string, Choice][] = [];
  try {
    const read: unknown = JSON.parse(store?.getItem(key) ?? "[]");
    if (Array.isArray(read)) kept = read.filter((x): x is [string, Choice] => Array.isArray(x) && typeof x[0] === "string" && (x[1] === "mute" || x[1] === "block"));
  } catch {
    /* storage off or spoiled: the choices last as long as the page */
  }
  const map = new Map(kept);
  return {
    get: (id) => map.get(id),
    set(id, choice) {
      map.delete(id);
      if (choice) map.set(id, choice);
      try {
        store?.setItem(key, JSON.stringify([...map].slice(-200)));
      } catch {
        /* as above */
      }
    },
  };
}

/** One call with one other player. The browser's version is device.ts. */
export type Link = {
  offer(): Promise<string>;
  answer(offer: string): Promise<string>;
  accept(answer: string): Promise<void>;
  setVolume(v: number): void;
  level(): number;
  state(): LinkState;
  /** the kinds of network address this side found (never the addresses), for the diagnostics */
  paths(): string;
  close(): void;
};

type Spot = { x: number; z: number; zone: string };
type Other = { voice: number; link: Link | null; call: number; tried: number; loud: number; since: number; down: number; fails: number; refused: number; broken: string };
const stranger = (): Other => ({ voice: -Infinity, link: null, call: 0, tried: -Infinity, loud: -Infinity, since: 0, down: 0, fails: 0, refused: -Infinity, broken: "" });

const spot = (s: unknown): Spot | null => {
  const v = s as { x?: unknown; z?: unknown; zn?: unknown } | null;
  return v && Number.isFinite(v.x) && Number.isFinite(v.z) ? { x: v.x as number, z: v.z as number, zone: String(v.zn ?? "") } : null;
};

export class Proximity implements RoomVoice {
  on = false;
  private me: Spot | null = null;
  private spots = new Map<string, Spot>();
  private others = new Map<string, Other>();
  private announced = -Infinity;
  private calls = 0;
  private ticked = -Infinity;
  /** a call could not be connected (the first failure of a run of them); `broken` if it could not even be set up */
  onTrouble: (paths: string, broken: string) => void = () => {};

  readonly room: VoiceRoom;
  private make: () => Link;
  private clock: () => number;

  private choices: Choices;

  constructor(room: VoiceRoom, make: () => Link, clock: () => number, choices: Choices = createChoices()) {
    this.choices = choices;
    this.room = room;
    this.make = make;
    this.clock = clock;
  }

  setOn(on: boolean) {
    if (on === this.on) return;
    this.on = on;
    this.announced = this.ticked = -Infinity;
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
    if (!b.ev?.some((e) => e?.k === "vc")) return b;
    for (const e of b.ev) if (e?.k === "vc") this.message(b.c, e);
    return { ...b, ev: b.ev.filter((e) => e?.k !== "vc") };
  }

  left() {
    for (const o of this.others.values()) this.hangUp(o);
    this.others.clear();
    this.on = false;
  }

  private other(cid: string) {
    let o = this.others.get(cid);
    if (!o) this.others.set(cid, (o = stranger()));
    return o;
  }

  private hangUp(o: Other) {
    o.link?.close();
    o.link = null;
    o.down = 0;
  }

  /** `broken`: why the call could not be set up on this device, or empty when no way through was found */
  private failed(o: Other, broken = "") {
    o.broken = broken;
    if (!o.fails++) this.onTrouble(o.link?.paths() ?? "", broken);
    this.hangUp(o);
  }

  private connect(o: Other) {
    o.since = this.clock();
    o.down = 0;
    try {
      return (o.link = this.make());
    } catch (e) {
      this.failed(o, (e as Error)?.name || "error");
      return null;
    }
  }

  private id(cid: string) {
    return this.room.peers.get(cid)?.ch ?? cid;
  }

  private choice(cid: string) {
    return this.choices.get(this.id(cid));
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
        o.voice = o.tried = -Infinity;
        o.fails = 0;
        this.hangUp(o);
      }
      return;
    }
    if (t === "on") {
      const o = this.other(from);
      const fresh = this.clock() - o.voice > STALE_MS;
      o.voice = this.clock();
      if (fresh) {
        o.tried = -Infinity;
        o.fails = 0;
        // tell a newcomer at once rather than at the next announcement
        if (this.on) this.announced = -Infinity;
      }
      return;
    }
    // they will not take a call from us: stop trying, and do not call it a network fault
    if (t === "no") {
      if (e.to !== this.room.cid) return;
      const o = this.other(from);
      o.refused = this.clock();
      o.fails = 0;
      this.hangUp(o);
      return;
    }
    // a voice that is off answers nothing: nobody can open a call to someone who has not turned it on
    if (!this.on || e.to !== this.room.cid || typeof e.sdp !== "string" || e.sdp.length > MAX_SDP) return;
    const o = this.other(from);
    o.voice = this.clock();
    const call = Number(e.n) || 0;
    if (t === "offer" && this.choice(from) === "block") this.room.event({ k: "vc", t: "no", to: from }, true);
    else if (t === "offer" && this.distance(from) <= DROP) {
      this.hangUp(o);
      const link = this.connect(o);
      if (!link) return;
      o.call = call;
      link.answer(e.sdp).then(
        (sdp) => o.link === link && this.room.event({ k: "vc", t: "answer", to: from, n: call, sdp }, true),
        (e) => this.drop(o, link, e),
      );
    } else if (t === "answer" && o.link && o.call === call) {
      const link = o.link;
      link.accept(e.sdp).catch((why) => this.drop(o, link, why));
    }
  }

  private drop(o: Other, link: Link, why: unknown) {
    if (o.link === link) this.failed(o, (why as Error)?.name || "error");
  }

  /** Forget every call and start over: what we had is from before the page stopped running. */
  private restart() {
    this.room.event({ k: "vc", t: "off" }, true);
    for (const o of this.others.values()) this.hangUp(o);
    this.others.clear();
    this.announced = -Infinity;
  }

  /** Called with every bundle sent (several times a second), and by the page's own timer. */
  tick() {
    if (!this.on) return;
    const now = this.clock();
    if (this.ticked > -Infinity && now - this.ticked > GAP_MS) this.restart();
    this.ticked = now;
    const announce = now - this.announced >= ANNOUNCE_MS;
    if (announce) {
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
      const d = this.distance(cid), choice = this.choice(cid), heard = now - o.voice <= STALE_MS;
      if (announce && heard && choice === "block") this.room.event({ k: "vc", t: "no", to: cid });
      if (o.link) {
        const state = o.link.state();
        if (state === "connected") {
          o.fails = o.down = 0;
          o.broken = "";
          o.since = -Infinity;
        } else if (state === "disconnected") o.down ||= now;
        if (!heard || d > DROP || choice === "block") this.hangUp(o);
        else if (state === "failed" || (state === "connecting" && now - o.since > CONNECT_MS) || (o.down && now - o.down > DOWN_MS)) this.failed(o);
      }
      // one side calls, so that two calls never cross
      const wait = Math.min(RETRY_MS * 2 ** Math.max(0, o.fails - 1), RETRY_MAX_MS);
      if (!o.link && this.room.cid < cid && choice !== "block" && now - o.refused > STALE_MS && heard && d <= JOIN && now - o.tried >= wait) this.call(cid, o);
      o.link?.setVolume(choice ? 0 : loudness(d));
    }
  }

  private call(cid: string, o: Other) {
    o.tried = this.clock();
    const link = this.connect(o);
    if (!link) return;
    const call = (o.call = ++this.calls);
    link.offer().then(
      (sdp) => o.link === link && this.room.event({ k: "vc", t: "offer", to: cid, n: call, sdp }, true),
      (e) => this.drop(o, link, e),
    );
  }

  /** Mute: not heard. Block: no call at all, so neither hears the other. null takes either back. */
  choose(cid: string, choice: Choice | null) {
    this.other(cid);
    this.choices.set(this.id(cid), choice);
    if (choice === "block") {
      this.room.event({ k: "vc", t: "no", to: cid }, true);
      this.hangUp(this.other(cid));
    }
    this.tick();
  }

  /** Everyone in the world with voice on, nearest first. */
  list() {
    const now = this.clock();
    return [...this.others]
      .filter(([cid, o]) => now - o.voice <= STALE_MS && this.room.peers.has(cid))
      .map(([cid, o]) => {
        const d = this.distance(cid), choice = this.choice(cid);
        const connected = o.link?.state() === "connected";
        const volume = connected && !choice ? loudness(d) : 0;
        if (volume > 0 && o.link!.level() > 0.02) o.loud = now;
        return {
          cid, name: this.room.peers.get(cid)!.name, distance: d, muted: choice === "mute", blocked: choice === "block", connected,
          /** near enough to be heard, and no connection can be made */
          trouble: o.fails > 0 && !connected && !choice && d <= FAR,
          /** why, when the call could not be set up at all; empty when the two networks could not meet */
          broken: o.broken,
          speaking: volume > 0 && now - o.loud <= SPEAK_HOLD_MS,
        };
      })
      .sort((a, b) => a.distance - b.distance);
  }
}
