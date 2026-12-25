/**
 * VOICE-02: people who talk to each other when you are near enough to overhear. A scene is a few lines between two or
 * three of them. The director picks one that fits what has happened, sends its people to the stop where they would
 * meet anyway, and lets them get on with it; it stops when you speak to one of them, walk off, or a fight starts.
 *
 * Friends side by side each have a village of their own, with its people wherever their rounds have taken them. Whoever's
 * game starts a scene tells the others which, and how long its people need to get there; they start the same one and
 * answer with how long theirs need; and all of them wait for the slowest, so nobody hears the end of a joke first.
 *
 * Pure: it knows the game only through `Stage`, so it runs under node --test (banter.test.ts).
 */
import { holds, type Cond, type DialogueCtx } from "../game/systems/dialogue/dialogue.ts";

export interface Scene {
  /** kept in the player's journal once heard: never reuse one for different words */
  id: string;
  /** everyone in it. The first to speak is the one who starts it. */
  cast: readonly string[];
  /** where they meet, in the order of `cast`: a stop on each one's own round, or a spot to walk over to. Without it, wherever they are close together. */
  at?: readonly (number | readonly [x: number, z: number])[];
  when?: Cond;
  /** who, and what they say, in turn */
  lines: readonly (readonly [who: string, text: string])[];
}

export interface Spot {
  x: number;
  z: number;
}
/** Somebody out and about. `free`: on their feet, out of doors, and not talking to you. `pace`: how fast they walk, in metres a second. */
export interface Body extends Spot {
  free: boolean;
  pace: number;
}

export interface Stage {
  me: Spot;
  body(id: string): Body | null;
  /** where stop `i` of their round is */
  stop(id: string, i: number): Spot | null;
  /** the way there on foot, corner by corner, as near as anybody can stand to it; null when there is none */
  way(id: string, to: Spot): readonly Spot[] | null;
  /** walk straight there next, and stay until released */
  send(id: string, to: Spot): void;
  /** stand facing `to`; `say` is what they are saying, or "" while they listen */
  hold(id: string, to: Spot, say: string): void;
  release(id: string): void;
  /** these come next: have their recordings ready, so that nobody waits for their own words */
  soon(lines: Scene["lines"]): void;
  /** the line begins: how many seconds it takes */
  speak(id: string, text: string): number;
  hush(): void;
}

/** how near you must be to the place for it to be worth starting, and how far you may go before they stop bothering */
const START = 17, LOSE = 24;
/** two people this close can talk without raising their voices; and how far apart a script may have them meet, as each may stop a step short */
const CLOSE = 4.8, MEET = 3.8;
/** how long they are given to walk over; nobody is asked who could only just make it */
const WALK = 34, SURE = 0.85;
/** near enough to a corner to turn it; and how long somebody may get no nearer before they are given up on: something is in the way that was not when they set off */
const CORNER = 0.5, HELD = 5;
/** the first word is never sooner than this after they are called together: a friend's answer has to get here. One that comes later than `ANSWER` is from somebody who joined late, and is not waited for */
const GRACE = 0.6, ANSWER = 2;
/** how many scenes are looked at in one go: finding the way round a village is not free */
const TRIES = 3;
const FIRST_REST = [9, 16] as const, REST = [38, 75] as const;
/** the same scene again, once there is nothing new to say */
const AGAIN = 12 * 60;
/** how long a friend's scene is worth joining: somebody who was waving at you when it started is free again by then. And how long one said here is still fresh in your ears */
const JOIN = 8, JUST = 60;

type State =
  | { on: "rest"; left: number }
  /** `need`: how long they take by their own reckoning. `hold`: no word before this long into it. `far`, `held`: the nearest they have been, all together, and for how long */
  | { on: "walk"; scene: Scene; left: number; ways: Spot[][]; need: number; hold: number; far: number; held: number }
  | { on: "talk"; scene: Scene; line: number; left: number; gap: boolean };
type Walk = Extract<State, { on: "walk" }>;

export class Banter {
  private readonly scenes: readonly Scene[];
  private readonly heard: Set<string>;
  private readonly rand: () => number;
  private readonly last = new Map<string, number>();
  private s: State;
  private t = 0;
  /** a scene somebody else in this world has just started, how much longer it is worth joining, and how long until they have their people together */
  private cued = { id: "", left: 0, need: 0 };
  /** called when a scene starts here, with how many seconds its people need (tell the others), and when its first line has been said (it counts as heard) */
  onStart: (id: string, need: number) => void = () => {};
  onHeard: (id: string) => void = () => {};

  constructor(scenes: readonly Scene[], heard: Iterable<string>, rand: () => number = Math.random) {
    this.scenes = scenes;
    this.heard = new Set(heard);
    this.rand = rand;
    this.s = { on: "rest", left: this.between(FIRST_REST) };
  }

  get state(): { on: State["on"]; scene: string; line: number; left: number } {
    const s = this.s;
    return { on: s.on, scene: s.on === "rest" ? "" : s.scene.id, line: s.on === "talk" ? s.line : -1, left: s.left };
  }

  /**
   * Another player here has just started this one, and their people need this long: hear the same, if its people are about
   * and it is as true for you. When it is the one that is starting here, that is their answer: they are waited for.
   */
  cue(id: string, need: number): void {
    const s = this.s, c = this.cued;
    if (s.on === "walk" && s.scene.id === id && WALK - s.left < ANSWER) s.hold = Math.max(s.hold, s.need, WALK - s.left + need);
    // somebody who was held up starts it late: not again, when it has only just been said here
    if (s.on !== "rest" || this.t - (this.last.get(id) ?? -Infinity) < JUST) return;
    const same = c.left > 0 && c.id === id;
    this.cued = { id, left: same ? c.left : JOIN, need: same ? Math.max(c.need, need) : need };
  }

  /** Everything off, at once: a fight, a menu, another land. */
  stop(stage: Stage): void {
    this.cued.left = 0;
    if (this.s.on === "rest") return;
    const cast = this.s.scene.cast;
    if (this.s.on === "talk") stage.hush();
    for (const id of cast) stage.release(id);
    this.s = { on: "rest", left: this.between(REST) };
  }

  update(dt: number, stage: Stage, ctx: DialogueCtx): void {
    this.t += dt;
    const s = this.s;
    s.left -= dt;
    if (s.on === "rest") {
      const cue = this.cued;
      const told = cue.left > 0 ? this.scenes.find((x) => x.id === cue.id && holds(x.when, ctx) && this.possible(x, stage)) : undefined;
      cue.left -= dt;
      cue.need -= dt;
      if (told) {
        const walk = this.plan(told, stage);
        // no way there from where they are: it is left to them
        cue.left = 0;
        if (walk) return this.begin(told, walk, stage, Math.max(cue.need, walk.need));
      }
      if (s.left > 0) return;
      // nobody about, or nothing to say: look again shortly
      if (!this.choose(stage, ctx)) s.left = 2.5;
      return;
    }
    const near = this.near(s.scene.cast, stage);
    if (near === null || near > LOSE) return this.stop(stage);
    if (s.on === "walk") {
      const met = this.together(s.scene, stage);
      if (met && WALK - s.left >= s.hold) {
        this.s = { on: "talk", scene: s.scene, line: -1, left: 0.5, gap: true };
        return this.face(this.s, stage, "");
      }
      const far = this.gather(s, stage);
      if (met || far < s.far - 0.2) {
        s.far = far;
        s.held = 0;
      } else s.held += dt;
      if (s.left <= 0 || s.held > HELD) this.stop(stage);
      return;
    }
    // between lines they look at whoever spoke last; at the end they stand a moment, then go about their day
    if (s.left > 0) return this.face(s, stage, s.gap ? "" : s.scene.lines[s.line][1]);
    if (!s.gap) {
      s.gap = true;
      // a breath before the answer: not the same each time, and the same for everybody who is listening
      s.left = s.line === s.scene.lines.length - 1 ? 0.9 : 0.16 + ((s.line * 7) % 10) * 0.03;
      if (s.line === 0) this.note(s.scene.id);
      return this.face(s, stage, "");
    }
    if (s.line + 1 >= s.scene.lines.length) return this.stop(stage);
    s.line++;
    s.gap = false;
    const [who, text] = s.scene.lines[s.line];
    s.left = stage.speak(who, text);
    stage.soon(s.scene.lines.slice(s.line + 1, s.line + 4));
    this.face(s, stage, text);
  }

  // -------------------------------------------------------------------- choosing

  /** Begins the next one, if there is one to begin. */
  private choose(stage: Stage, ctx: DialogueCtx): boolean {
    const can = this.scenes.filter((x) => holds(x.when, ctx) && this.possible(x, stage));
    // something new if there is anything; else what they said longest ago, and not too soon
    const fresh = can.filter((x) => !this.heard.has(x.id));
    const old = can.filter((x) => this.heard.has(x.id) && this.t - (this.last.get(x.id) ?? -AGAIN * (0.4 + 0.6 * this.rand())) >= AGAIN);
    old.sort((a, b) => (this.last.get(a.id) ?? 0) - (this.last.get(b.id) ?? 0));
    for (let n = 0; n < TRIES && fresh.length + old.length; n++) {
      const x = fresh.length ? fresh.splice(Math.floor(this.rand() * fresh.length) % fresh.length, 1)[0] : old.shift()!;
      const walk = this.plan(x, stage);
      if (!walk) continue;
      this.begin(x, walk, stage, 0);
      return true;
    }
    return false;
  }

  /** Everyone in it is about, the place is near enough to you to overhear, and one of them near enough not to be given up on at once. */
  private possible(x: Scene, stage: Stage): boolean {
    const bodies = x.cast.map((id) => stage.body(id));
    if (bodies.some((b) => !b?.free)) return false;
    const spots = x.at ? x.cast.map((id, i) => place(x.at![i], (n) => stage.stop(id, n))) : (bodies as Spot[]);
    if (spots.some((p) => !p)) return false;
    if (x.at ? !bodies.every((b, i) => canCome(b!, spots[i]!, b!.pace)) : !close(spots as Spot[])) return false;
    const within = (at: readonly (Spot | null | undefined)[], reach: number) => at.some((p) => apart(p!, stage.me) < reach);
    return within(spots, START) && within(bodies, LOSE);
  }

  /** How everybody gets there, and how long the slowest of them takes; null when somebody has no way, or could only just make it. */
  private plan(x: Scene, stage: Stage): Pick<Walk, "ways" | "need"> | null {
    const ways: Spot[][] = [];
    let need = 0;
    for (const [i, a] of (x.at ?? []).entries()) {
      const id = x.cast[i], b = stage.body(id)!, way = stage.way(id, place(a, (n) => stage.stop(id, n))!);
      const t = way ? length(b, way) / b.pace : Infinity;
      if (t > WALK * SURE) return null;
      ways.push([...way!]);
      need = Math.max(need, t);
    }
    // something may stand on the spot, and they stop beside it
    return close(ways.map((w) => w[w.length - 1]), MEET) ? { ways, need } : null;
  }

  private begin(x: Scene, { ways, need }: Pick<Walk, "ways" | "need">, stage: Stage, hold: number): void {
    this.cued.left = 0;
    const s: Walk = (this.s = { on: "walk", scene: x, left: WALK, ways, need, hold: Math.max(GRACE, hold), far: Infinity, held: 0 });
    this.onStart(x.id, need);
    stage.soon(x.lines.slice(0, 3));
    this.gather(s, stage);
  }

  /** Everybody on to their next corner. How far they still have to go, all together. */
  private gather(s: Walk, stage: Stage): number {
    let far = 0;
    s.ways.forEach((way, i) => {
      const id = s.scene.cast[i], b = stage.body(id);
      if (!b) return;
      // when you are standing on the very spot, beside you will do
      const there = (p: Spot) => apart(b, p) < (apart(stage.me, p) < CORNER ? 1.5 : CORNER);
      while (way.length > 1 && there(way[0])) way.shift();
      stage.send(id, there(way[0]) ? b : way[0]);
      far += length(b, way);
    });
    return far;
  }

  private together(x: Scene, stage: Stage): boolean {
    const b = x.cast.map((id) => stage.body(id));
    return b.every((p) => !!p?.free) && close(b as Spot[]);
  }

  private note(id: string): void {
    this.last.set(id, this.t);
    if (this.heard.has(id)) return;
    this.heard.add(id);
    this.onHeard(id);
  }

  // -------------------------------------------------------------------- playing

  /** Everyone looks at the one speaking; the speaker looks at whoever they are answering. */
  private face(s: Extract<State, { on: "talk" }>, stage: Stage, say: string): void {
    const { cast, lines } = s.scene;
    const who = lines[Math.max(0, s.line)][0];
    const other = lines.slice(0, Math.max(0, s.line)).reverse().find(([w]) => w !== who)?.[0] ?? cast.find((c) => c !== who)!;
    for (const id of cast) {
      const to = stage.body(id === who ? other : who);
      if (to) stage.hold(id, to, id === who ? say : "");
    }
  }

  /** How far you are from the nearest of them; null when one has gone, or is talking to you. */
  private near(cast: readonly string[], stage: Stage): number | null {
    let d = Infinity;
    for (const id of cast) {
      const b = stage.body(id);
      if (!b?.free) return null;
      d = Math.min(d, apart(b, stage.me));
    }
    return d;
  }

  private between([a, b]: readonly [number, number]): number {
    return a + (b - a) * this.rand();
  }
}

const place = (at: number | readonly [number, number], stop: (i: number) => Spot | null | undefined): Spot | null | undefined => (typeof at === "number" ? stop(at) : { x: at[0], z: at[1] });
const apart = (a: Spot, b: Spot) => Math.hypot(a.x - b.x, a.z - b.z);
const length = (from: Spot, way: readonly Spot[]) => way.reduce((d, p, i) => d + apart(i ? way[i - 1] : from, p), 0);
/** somebody at `from` would be at `to` before the others gave up on them */
export const canCome = (from: Spot, to: Spot, pace: number) => apart(from, to) <= pace * WALK * SURE;
/** near enough to the next one along to talk without shouting */
const close = (p: readonly Spot[], reach = CLOSE) => p.every((a, i) => i === 0 || p.slice(0, i).some((b) => apart(a, b) <= reach));

/** What is wrong with a list of scenes (empty when nothing is): checked by a test, so a broken one cannot ship. */
export function lintScenes(scenes: readonly Scene[], stops: (id: string) => readonly Spot[] | null): string[] {
  const out: string[] = [];
  const ids = new Set<string>();
  for (const x of scenes) {
    if (ids.has(x.id)) out.push(`${x.id}: two scenes have this id`);
    ids.add(x.id);
    if (!/^[a-z][a-z0-9_]*$/.test(x.id)) out.push(`${x.id}: ids are lower case, digits and _`);
    if (x.cast.length < 2) out.push(`${x.id}: a scene needs two people`);
    if (new Set(x.cast).size !== x.cast.length) out.push(`${x.id}: somebody is in it twice`);
    if (x.lines.length < 2) out.push(`${x.id}: one line is not a conversation`);
    for (const c of x.cast) if (!x.lines.some(([w]) => w === c)) out.push(`${x.id}: ${c} never speaks`);
    for (const [w, t] of x.lines) {
      if (!x.cast.includes(w)) out.push(`${x.id}: ${w} speaks and is not in the cast`);
      if (!t.trim() || t !== t.trim()) out.push(`${x.id}: an empty or untrimmed line`);
      if (t.length > 170) out.push(`${x.id}: too long to read over a head: "${t.slice(0, 40)}..."`);
    }
    const rounds = x.cast.map(stops);
    x.cast.forEach((c, i) => {
      if (!rounds[i]) out.push(`${x.id}: nobody here is called ${c}`);
    });
    if (x.at) {
      if (x.at.length !== x.cast.length) out.push(`${x.id}: a stop for each of them`);
      const spots = x.at.map((s, i) => place(s, (n) => rounds[i]?.[n]));
      if (spots.some((p) => !p)) out.push(`${x.id}: a stop that is not on their round`);
      else if (!close(spots as Spot[], MEET)) out.push(`${x.id}: they would meet too far apart to talk`);
    }
  }
  return out;
}
