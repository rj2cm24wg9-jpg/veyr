/**
 * CB-02 readability: what a struck foe shows, and where the numbers over a fight sit. Pure: no
 * three.js, no DOM, no timers, and damage is never read or changed.
 *
 * - `struckLook`: a blow on flesh, bone, wood, metal or a spirit throws different matter and warms or
 *   cools the foe's own paint for a moment, so a guard, plate and bare flesh are told apart at a glance.
 * - `Lanes`: numbers and words on screen never print over one another; the newest keeps its place.
 * - `keepClear`: the HUD's own boxes, told by the HUD. A word that would rise onto one stops under it.
 */

export type Matter = "flesh" | "bone" | "wood" | "metal" | "spirit";

/** What each foe is made of where a weapon meets it. Anything not listed is flesh. */
const MATTER: Record<string, Matter> = {
  soldier: "wood", horse: "wood", mouse: "wood",
  skeleton: "bone", crypt_dead: "bone", necromancer: "bone", grave_confessor: "bone", grave_king: "bone",
  black_guard: "metal", keep_knight: "metal", undead_knight: "metal", standard_bearer: "metal", finlay: "metal",
  ghost: "spirit",
};
export const matterOf = (kind: string): Matter => MATTER[kind] ?? "flesh";

export type StruckLook = {
  /** colour the foe's own paint is lifted toward, and how far (1 = its normal brightness) */
  tint: number;
  gain: number;
  /** bright motes (metal on metal, or a spirit coming apart): count, colour */
  sparks: [number, number];
  /** solid matter knocked loose: count, colour */
  chips: [number, number];
  /** length of the cut drawn where the blade met it, metres (0 = none), and its colour */
  cut: number;
  cutColor: number;
  guarded: boolean;
};

const CHIPS: Record<Matter, number> = { flesh: 0x8c7452, bone: 0xd8ccb0, wood: 0x9a6a3c, metal: 0x4a4650, spirit: 0x8ad8c8 };

export function struckLook(o: { matter: Matter; heavy?: boolean; guarded?: boolean; fire?: boolean }): StruckLook {
  const heavy = !!o.heavy;
  // Ember has its own burst; the foe only glows
  if (o.fire) return { tint: 0xff8a3c, gain: 2.1, sparks: [0, 0], chips: [0, 0], cut: 0, cutColor: 0, guarded: false };
  // turned aside: cold steel light, sparks, nothing knocked loose, and no cut
  if (o.guarded) return { tint: 0xa9b4d8, gain: 1.6, sparks: [14, 0xffe2b0], chips: [0, 0], cut: 0, cutColor: 0, guarded: true };
  const metal = o.matter === "metal", spirit = o.matter === "spirit";
  return {
    tint: metal ? 0xd6dcf0 : spirit ? 0xa8f0e0 : 0xffc890,
    gain: heavy ? 3.4 : 2.6,
    sparks: metal ? [heavy ? 18 : 10, 0xffd890] : spirit ? [heavy ? 12 : 7, 0x9af0e0] : [0, 0],
    chips: spirit ? [0, 0] : [Math.round((heavy ? 14 : 7) * (metal ? 0.5 : 1)), CHIPS[o.matter]],
    cut: heavy ? 2.5 : 1.8,
    cutColor: spirit ? 0xb8fff0 : heavy ? 0xffd9a0 : 0xfff0d8,
    guarded: false,
  };
}

/** Seconds a struck foe stays lit (`Mob.flash` counts down from it). */
export const FLASH_TIME = 0.12;
/** 1 for the first third (the frame the blow holds), then an easy fall to 0: never a hard on and off. */
export function flashLevel(left: number, dur = FLASH_TIME): number {
  if (!(left > 0)) return 0;
  const k = Math.min(1, left / dur / (2 / 3));
  return k * k * (3 - 2 * k);
}

/** Centre and size, px. */
export type Box = { x: number; y: number; w: number; h: number };

let hud: readonly Box[] = [];
/** Where the objective, the party, the boss's bar and the other HUD boxes stand now: words stay off them. */
export function keepClear(boxes: readonly Box[]) {
  hud = boxes;
  span.top = Infinity;
  span.bottom = -Infinity;
  for (const b of boxes) {
    span.top = Math.min(span.top, b.y - b.h / 2);
    span.bottom = Math.max(span.bottom, b.y + b.h / 2);
  }
}
/** From the top of the highest box to the foot of the lowest: as much of the screen as is sure to be seen. */
const span = { top: Infinity, bottom: -Infinity };
/** A foe's bar is drawn at its foe whatever is there; anything taller is a word, and gives way to the HUD. */
const BAR = 10;
/** The furthest a word is moved down when it is given a place, px. Once it has one it keeps it. */
const REACH = 200;
/** Nothing this narrow is a word: a blow's number or a foe's "!", which must be read whatever else is on screen. */
const NUMBER = 52;
/** How far a held word lets the one rising under it press in, px. */
const SLACK = 6;
/** After this many frames a word has been read: if the HUD opens over it, it goes, rather than leap further than `HOP` px. A number
 * or a foe's "!" moves instead, for as long as it lasts. */
const READ = 12;
const HOP = 60;
/** A foe's "!" is narrower than any number. One that made way goes back once it is `HOME` px off and its foe has been
 * clear for `SETTLED` frames; a number stays where it was first read. */
const MARK = 15;
const HOME = 90;
const SETTLED = 12;
/** How much of the way to its place a word is drawn nearer each frame, at 60 a second. */
const EASE = 0.26;
/** Below any screen. */
export const AWAY = 1e5;
const hits = (b: Box, x: number, y: number, w: number, h: number) => Math.abs(b.x - x) < (b.w + w) / 2 && Math.abs(b.y - y) < (b.h + h) / 2 - 0.01;

/** Whether the HUD lies between `at`, where a text is drawn, and `y`, where it is to be. */
const barred = (x: number, at: number, y: number, w: number, h: number) => Math.abs(at - y) > SLACK * 2 && hud.some((q) => hits(q, x, (at + y) / 2, w - 8, h + Math.abs(at - y) - SLACK * 2));

/** A foe's "!" that moves further than this on screen in a frame, px, is being swung round by the camera. */
const STEADY = 12;
/** The furthest a text's own spot moves on screen in a frame, px. Several blows can land at once, and their numbers look
 * alike: for those, only a fast turn of the camera. */
const SAME = 60;
const SAME_NUMBER = 36;

type Place = Box & { /** where it would stand if nothing were in the way */ own: number; /** moved off its own spot by the HUD */ moved: boolean; /** found again this frame */ seen: boolean; /** frames shown; -1: it has bowed out for good */ age: number; /** px above its own spot it is drawn, about: it eases there */ lift: number; /** frames its own spot has been clear while it stood away from it */ clear: number; /** frames left in which the camera's swing still shows in how it is drawn */ turn: number };

/** Screen places taken this frame. Offer the newest text first: later ones give way upward. */
export class Lanes {
  private taken: Place[] = [];
  private n = 0;
  /** last frame's, so that a word moved off the HUD stays where it was put instead of hopping about */
  private last: Place[] = [];
  private lastN = 0;
  begin() {
    const t = this.last;
    this.last = this.taken;
    this.lastN = this.n;
    this.taken = t;
    this.n = 0;
  }
  /** The same text last frame, as near as its size and place can tell: the nearest, and never one a foe's width away. */
  private before(x: number, y: number, w: number, h: number): Place | null {
    let best: Place | null = null, near = w <= NUMBER ? SAME_NUMBER : SAME + 0.1;
    for (let i = 0; i < this.lastN; i++) {
      const b = this.last[i];
      if (b.seen || b.w !== w || b.h !== h) continue;
      const d = Math.max(Math.abs(b.x - x), Math.abs(b.own - y));
      if (d < near) { near = d; best = b; }
    }
    if (best) best.seen = true;
    return best;
  }
  /** A foe's "!" that the camera has swung may be any of last frame's, and is still drawn off its spot by as much as that
   * one was. Whether it could be seen on its way to standing `lift` off its spot. */
  private adrift(lift: number, w: number, h: number) {
    for (let i = 0; i < this.lastN; i++) {
      const b = this.last[i];
      if (b.w === w && b.h === h && b.y < AWAY && b.lift >= 0 && Math.abs(b.lift - lift) > SLACK) return true;
    }
    return false;
  }
  /** `slack`: px a word below may press into it, the frame before that word learns to queue */
  private free(x: number, y: number, w: number, h: number, slack = 0) {
    for (const b of hud) if (hits(b, x, y, w, h)) return false;
    for (let i = 0; i < this.n; i++) if (hits(this.taken[i], x, y, w, h - slack * 2)) return false;
    return true;
  }
  /** A word already held under the HUD, and still to be placed this frame, stands here. */
  private held(x: number, y: number, w: number, h: number) {
    for (let i = 0; i < this.lastN; i++) if (this.last[i].moved && !this.last[i].seen && hits(this.last[i], x, y, w, h)) return true;
    return false;
  }
  /** The first place downward clear of the HUD and the words placed, and of those still to come if `polite`. */
  private under(x: number, y: number, w: number, h: number, polite: boolean): number {
    const from = y;
    for (let moved = true, guard = 0; moved && guard < 32; guard++) {
      moved = false;
      for (const b of hud) if (hits(b, x, y, w, h)) { y = b.y + (b.h + h) / 2; moved = true; }
      for (let i = 0; i < this.n; i++) if (hits(this.taken[i], x, y, w, h)) { y = this.taken[i].y + (this.taken[i].h + h) / 2; moved = true; }
      if (polite) for (let i = 0; i < this.lastN; i++) {
        const b = this.last[i];
        if (b.moved && !b.seen && hits(b, x, y, w, h)) { y = b.y + (b.h + h) / 2; moved = true; }
      }
    }
    return y - from > REACH ? AWAY : y;
  }
  /** The nearest gap for a number, above or below, on the part of the screen the HUD spans. */
  private gap(x: number, y: number, w: number, h: number, polite: boolean): number {
    const { top, bottom } = span;
    let best = AWAY;
    const fits = (at: number) => at - h / 2 >= top && at + h / 2 <= bottom && Math.abs(at - y) < Math.abs(best - y) && this.free(x, at, w, h) && !(polite && this.held(x, at, w, h));
    const beside = (b: Box) => {
      if (Math.abs(b.x - x) >= (b.w + w) / 2 || b.y === AWAY) return;
      const reach = (b.h + h) / 2;
      if (fits(b.y - reach)) best = b.y - reach;
      if (fits(b.y + reach)) best = b.y + reach;
    };
    if (fits(bottom - h / 2)) best = bottom - h / 2;
    if (fits(top + h / 2)) best = top + h / 2;
    for (const b of hud) beside(b);
    for (let i = 0; i < this.n; i++) beside(this.taken[i]);
    if (polite) for (let i = 0; i < this.lastN; i++) if (this.last[i].moved && !this.last[i].seen) beside(this.last[i]);
    return best;
  }
  /** The y (px, centre) at which a `w` by `h` box centred on `x` clears everything placed so far: at or above `y`, or under the HUD if that is in the way, or `AWAY`. A number that finds none takes the nearest gap either way. */
  place(x: number, y: number, w: number, h: number): number {
    const was = h > BAR ? this.before(x, y, w, h) : null, own = y;
    for (let moved = true, guard = 0; moved && guard < 32; guard++) {
      moved = false;
      for (let i = 0; i < this.n; i++) {
        const b = this.taken[i];
        if (!hits(b, x, y, w, h)) continue;
        y = b.y - (b.h + h) / 2;
        moved = true;
      }
    }
    const small = h > BAR && w <= NUMBER && hud.length > 0;
    const stopped = h > BAR && ((small && (y + h / 2 > span.bottom || y - h / 2 < span.top)) || hud.some((b) => hits(b, x, y, w, h)) || this.held(x, y, w, h));
    let away = false;
    const clear = was && w <= MARK && !stopped ? was.clear + 1 : 0;
    if (was && (was.moved || stopped) && (was.y >= Math.min(y, own) - SLACK || (small && was.moved)) && (clear < SETTLED || Math.abs(y - was.y) < HOME) && was.y < AWAY && this.free(x, was.y, w, h, SLACK)) {
      // it has reached the HUD, or the last of those waiting under it: it stops where it is, and the newer ones queue below
      y = was.y;
      away = true;
    } else if (stopped) {
      // no way up: down. A newer word may take an older one's place: that one waits out of sight, and comes back if a place opens while it lasts
      const from = small ? Math.max(y, span.top + h / 2) : y;
      for (const polite of [true, false]) {
        y = this.under(x, from, w, h, polite);
        // a number goes up only if there is no place below
        if (small && (y === AWAY || y + h / 2 > span.bottom)) y = this.gap(x, from, w, h, polite);
        if (y !== AWAY) break;
      }
      if (y === AWAY && small) y = this.gap(x, from, w - 8, h, false); // into the air the HUD's boxes are given at their sides
      away = true;
    }
    // it eases to a new place over some frames, unless it stands below its own spot: where the HUD lies on the way it
    // is out of sight for one, and next seen where it belongs
    let lift = own - y;
    const swung = small && w <= MARK && !(was && Math.max(Math.abs(was.x - x), Math.abs(was.own - own)) <= STEADY);
    const turn = swung ? SETTLED : was ? Math.max(0, was.turn - 1) : 0;
    if (swung) { if (this.adrift(lift, w, h)) y = AWAY; }
    else if (small && was && was.y < AWAY && y < AWAY && was.lift >= 0) {
      if ((turn > 0 || Math.abs(was.y - y) > SLACK) && barred(x, own - was.lift, y, w, h)) y = AWAY;
      else lift = was.lift + (lift - was.lift) * EASE;
    }
    let age = was ? was.age : 0;
    if (!small && age > READ && was!.y < AWAY && away && y - was!.y > HOP) age = -1;
    if (age < 0) { y = AWAY; away = true; } else if (y < AWAY) age++;
    const b = this.taken[this.n] ?? (this.taken[this.n] = { x: 0, y: 0, w: 0, h: 0, own: 0, moved: false, seen: false, age: 0, lift: 0, clear: 0, turn: 0 });
    b.x = x; b.y = y; b.w = w; b.h = h; b.moved = away; b.seen = false; b.age = age; b.own = own; b.lift = lift; b.clear = clear; b.turn = turn;
    this.n++;
    return y;
  }
}
