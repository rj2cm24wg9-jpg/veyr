/**
 * How hard each boss fights, by the number of fighters (1..4). Health already grows with the
 * party on the server (`bossHp`); this is the rest: how hard its own blows land, how short its
 * pauses are, and a pressure attack of its own that reaches players who stand back.
 *
 * No browser or engine code here, so the numbers and the scheduling are unit-tested.
 */

/** Who a pressure attack lands on. */
export type PressPattern =
  /** whoever stands farthest from the boss (Cookie: nobody hides behind the toy box) */
  | "far"
  /** whoever stands nearest the boss (Bram: the roots grab whoever crowds him) */
  | "near"
  /** every fighter at once (Boe: the collar flares) */
  | "all"
  /** a few fighters, each given a short run of circles (Finlay: the captain's order) */
  | "volley"
  /** circles that follow each chosen fighter, longer every phase, everyone in the last (the Grave King) */
  | "tide"
  /** the nearest fighter and the farthest at once (Stevie: one order on the counter, one out the back) */
  | "split"
  /** whoever stands thickest in the party, with the most company close by (Gus: the grease goes where the crowd is) */
  | "crowd"
  /** whoever is most hurt (Sal: the sauce finds the one already bleeding) */
  | "hurt"
  /** everyone standing off the pit, more than `RING_R` from the boss; the farthest when nobody is (Pete: the smoke rolls out) */
  | "ring";

/** Pete's pit: inside this the smoke does not reach (m). */
export const RING_R = 6;

export type Press = {
  pattern: PressPattern;
  /** first phase it is used in */
  from: number;
  /** seconds between uses */
  every: number;
  /** fighters chosen each time */
  targets: number;
  /** circles per chosen fighter, and seconds between them */
  chain: number;
  gap: number;
  /** each circle: radius (m), warning (s), damage */
  r: number;
  t: number;
  dmg: number;
  text: string;
};

export type BossTune = {
  /** on the boss's own blows */
  dmg: number;
  /** on its pauses between attacks: below 1 is faster */
  pace: number;
  press: Press;
};

type Base = { dmg: number; pace: number; press: Omit<Press, "targets"> };

const BASE: Record<string, Base> = {
  cookie: { dmg: 1.2, pace: 0.85, press: { pattern: "far", from: 2, every: 9, chain: 1, gap: 0, r: 2.4, t: 1.5, dmg: 14, text: "Catch!" } },
  boe: { dmg: 1.25, pace: 0.85, press: { pattern: "all", from: 2, every: 8.5, chain: 1, gap: 0, r: 2.2, t: 1.35, dmg: 18, text: "The collar flares." } },
  bram: { dmg: 1.15, pace: 0.9, press: { pattern: "near", from: 2, every: 10, chain: 1, gap: 0, r: 2.4, t: 1.5, dmg: 16, text: "The roots answer." } },
  finlay: { dmg: 1.25, pace: 0.8, press: { pattern: "volley", from: 2, every: 10, chain: 2, gap: 0.7, r: 2.2, t: 1.3, dmg: 26, text: "Hold the line!" } },
  stevie: { dmg: 1.05, pace: 0.95, press: { pattern: "split", from: 2, every: 10, chain: 1, gap: 0, r: 2.4, t: 1.5, dmg: 16, text: "Order up!" } },
  // STEVIE-03: his three lieutenants, gentler than he is, each with a pressure attack of its own
  gus: { dmg: 1.02, pace: 0.98, press: { pattern: "crowd", from: 2, every: 11, chain: 1, gap: 0, r: 2.2, t: 1.6, dmg: 10, text: "Grease fire!" } },
  sal: { dmg: 1.03, pace: 0.97, press: { pattern: "hurt", from: 2, every: 10.5, chain: 2, gap: 0.8, r: 2.0, t: 1.5, dmg: 11, text: "Extra sauce!" } },
  pete: { dmg: 1.04, pace: 0.96, press: { pattern: "ring", from: 2, every: 10, chain: 1, gap: 0, r: 2.6, t: 1.5, dmg: 14, text: "Smoke's rolling!" } },
  grave_king: { dmg: 1.4, pace: 0.75, press: { pattern: "tide", from: 1, every: 9, chain: 2, gap: 0.6, r: 2.4, t: 1.25, dmg: 30, text: "The graves remember you." } },
};

/** The shortest warning any circle gives: a lone player can always walk out of one. */
export const PRESS_MIN_TELL = 1.2;

export function fightersOf(n: number): number {
  return Math.max(1, Math.min(4, Math.round(n) || 1));
}

/**
 * The tuning for a boss at a party size and phase. Unknown bosses fight as written.
 * `realmDmg` (MP-31 fix, veyrmarch.ff.mpB with a locked party of two or more): the realm's `dmg[n-1]` is then the only
 * party scaling of the boss's own blows, so the party-dependent part (the 0.08 per extra fighter) is left out and
 * only the boss's own base remains. Pace and the pressure attack still follow the party.
 */
export function bossTune(id: string, fighters: number, phase = 1, realmDmg = false): BossTune | null {
  const b = BASE[id];
  if (!b) return null;
  const n = fightersOf(fighters);
  const p = b.press;
  const last = phase >= 3;
  const few = p.pattern === "far" || p.pattern === "near" || p.pattern === "crowd" || p.pattern === "hurt";
  const targets = p.pattern === "all" || (p.pattern === "tide" && last) ? n : few ? 1 + Math.floor((n - 1) / 3) : p.pattern === "split" ? Math.min(2, n) : Math.ceil(n / 2);
  return {
    dmg: realmDmg ? b.dmg : +(b.dmg * (1 + 0.08 * (n - 1))).toFixed(3),
    pace: +(b.pace * (1 - 0.05 * (n - 1))).toFixed(3),
    press: {
      ...p,
      targets,
      chain: p.pattern === "tide" ? p.chain + Math.max(0, phase - 1) : p.chain,
      every: +(p.every * (1 - 0.1 * (n - 1))).toFixed(2),
      t: Math.max(PRESS_MIN_TELL, p.t),
    },
  };
}

export type PressFoe = { x: number; z: number; dead?: boolean; hp?: number; maxHp?: number };
export type PressHit<T> = { target: T; r: number; t: number; dmg: number; text?: string };

/**
 * Schedules a boss's pressure attack. The boss calls `step` every frame it is fighting and puts
 * a circle under each returned target, where that target stands at that moment (so a chain
 * follows a player who keeps moving, and punishes one who stops).
 */
export class Pressure<T extends PressFoe> {
  /** the most fighters seen this fight: leaving the arena does not make it easier */
  party = 1;
  private clock = 0;
  private turn = 0;
  private queue: { at: number; target: T; text?: string }[] = [];
  private el = 0;
  readonly id: string;
  private rng: () => number;
  constructor(id: string, rng: () => number = Math.random) {
    this.id = id;
    this.rng = rng;
  }

  reset() {
    this.party = 1;
    this.clock = 0;
    this.turn = 0;
    this.el = 0;
    this.queue = [];
  }

  tune(phase = 1): BossTune | null {
    return bossTune(this.id, this.party, phase);
  }

  /** The multiplier on the boss's own blows; `realm` when the realm's party multiplier is the only party scaling (MP-31) */
  dmgMult(realm: boolean, phase = 1): number {
    return bossTune(this.id, this.party, phase, realm)?.dmg ?? 1;
  }

  step(dt: number, phase: number, foes: readonly T[], bx: number, bz: number): PressHit<T>[] {
    const alive = foes.filter((f) => !f.dead);
    this.party = Math.max(this.party, fightersOf(alive.length));
    const tune = this.tune(phase);
    if (!tune || !alive.length) return [];
    const p = tune.press;
    this.el += dt;
    const out: PressHit<T>[] = [];
    for (let i = 0; i < this.queue.length; ) {
      const q = this.queue[i];
      if (this.el < q.at) {
        i++;
        continue;
      }
      this.queue.splice(i, 1);
      if (!q.target.dead && alive.includes(q.target)) out.push({ target: q.target, r: p.r, t: p.t, dmg: p.dmg, text: q.text });
    }
    if (phase < p.from) return out;
    this.clock += dt;
    if (this.clock < p.every || this.queue.length) return out;
    this.clock = 0;
    const chosen = this.choose(p, alive, bx, bz);
    chosen.forEach((target, k) => {
      for (let c = 0; c < p.chain; c++) this.queue.push({ at: this.el + c * p.gap + k * 0.15, target, text: c === 0 && k === 0 ? p.text : undefined });
    });
    return out;
  }

  private choose(p: Press, alive: T[], bx: number, bz: number): T[] {
    const n = Math.min(p.targets, alive.length);
    if (p.pattern === "all" || n === alive.length) return [...alive];
    if (p.pattern === "far") return [...alive].sort((a, b) => Math.hypot(b.x - bx, b.z - bz) - Math.hypot(a.x - bx, a.z - bz)).slice(0, n);
    if (p.pattern === "split") {
      const by = [...alive].sort((a, b) => Math.hypot(a.x - bx, a.z - bz) - Math.hypot(b.x - bx, b.z - bz));
      return n < 2 ? by.slice(0, 1) : [by[0], by[by.length - 1]];
    }
    const dist = (f: T) => Math.hypot(f.x - bx, f.z - bz);
    if (p.pattern === "near") return [...alive].sort((a, b) => dist(a) - dist(b)).slice(0, n);
    if (p.pattern === "crowd") {
      const company = (f: T) => alive.reduce((s, o) => s + (o === f ? 0 : Math.hypot(o.x - f.x, o.z - f.z)), 0);
      return [...alive].sort((a, b) => company(a) - company(b) || dist(a) - dist(b)).slice(0, n);
    }
    if (p.pattern === "hurt") {
      const left = (f: T) => (f.hp ?? 1) / Math.max(1, f.maxHp ?? f.hp ?? 1);
      return [...alive].sort((a, b) => left(a) - left(b) || dist(a) - dist(b)).slice(0, n);
    }
    if (p.pattern === "ring") {
      const by = [...alive].sort((a, b) => dist(b) - dist(a));
      const out = by.filter((f) => dist(f) > RING_R).slice(0, n);
      return out.length ? out : by.slice(0, 1);
    }
    // volley and tide take turns through the party, so nobody is singled out for the whole fight
    const start = this.turn === 0 ? Math.floor(this.rng() * alive.length) : this.turn;
    this.turn = start + 1;
    return Array.from({ length: n }, (_, k) => alive[(start + k) % alive.length]);
  }
}

/**
 * Boss poise (veyrmarch.ff.poise, off by default): a heavy blow chips a bar, and a broken bar staggers
 * the boss for a moment, then the boss shrugs it off for `immune` seconds (the same one-per-8-s limit
 * the realm puts on parries, so a party cannot chain it). Only the bosses listed here have a bar; the
 * bar grows `grow` per phase, and refills when nobody has struck for `regenAfter` seconds. It lives
 * on the runner only: puppets never stagger on their own.
 */
export type BossPoiseDef = { max: number; light: number; heavy: number; regenAfter: number; regen: number; immune: number; stagger: number; grow: number };

export const BOSS_POISE: Record<string, BossPoiseDef> = {
  bram: { max: 320, light: 6, heavy: 42, regenAfter: 3, regen: 14, immune: 8, stagger: 1.5, grow: 0.25 },
  grave_king: { max: 520, light: 5, heavy: 46, regenAfter: 3, regen: 16, immune: 8, stagger: 1.25, grow: 0.25 },
};

export class BossPoise {
  cur: number;
  private since = 0;
  private immuneLeft = 0;
  private readonly def: BossPoiseDef | null;
  constructor(id: string) {
    this.def = BOSS_POISE[id] ?? null;
    this.cur = this.def?.max ?? 0;
  }
  get has() {
    return !!this.def;
  }
  /** the bar's size in a phase */
  max(phase: number) {
    return this.def ? Math.round(this.def.max * (1 + this.def.grow * (Math.max(1, phase) - 1))) : 0;
  }
  reset() {
    this.cur = this.def?.max ?? 0;
    this.since = 0;
    this.immuneLeft = 0;
  }
  tick(dt: number, phase: number) {
    const d = this.def;
    if (!d) return;
    this.immuneLeft = Math.max(0, this.immuneLeft - dt);
    this.since += dt;
    if (this.since >= d.regenAfter) this.cur = Math.min(this.max(phase), this.cur + d.regen * dt);
  }
  /** A blow lands. True when it breaks the bar: the boss staggers for `stagger` seconds. */
  hit(heavy: boolean, phase: number): boolean {
    const d = this.def;
    if (!d || this.immuneLeft > 0) return false;
    this.since = 0;
    this.cur = Math.min(this.max(phase), this.cur) - (heavy ? d.heavy : d.light);
    if (this.cur > 0) return false;
    this.cur = this.max(phase);
    this.immuneLeft = d.immune;
    return true;
  }
  get stagger() {
    return this.def?.stagger ?? 0;
  }
}
