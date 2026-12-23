/**
 * TRACKS-01: whoever walks on earth or grass leaves prints, each kind its own, and a wounded beast leaves blood between
 * them, so a deer that bolts can be followed to where it stopped. Only a picture: made on each screen from bodies it
 * already draws, never saved or sent. A body thrown back by a blow does not step, it scrapes: heels, or all of it.
 * SKID-02: what it leaves is the floor's own: ruts in earth, pale scuffs on stone, raw scratches in planks; and earth is
 * heaped up where it stops, as it is where a charge digs in.
 * FALL-01: a body that dies leaves the hollow it fell in, and throws the ground up round it as it lands.
 * Dry ground keeps a mark until it wears off; rain washes it out sooner, blood first. Drawn by ContactShadows (engine/dusk.ts) in the draw call it already has.
 *
 * Pure: no scene, no clock.
 */
export type Foot = "boot" | "hoof" | "shoe" | "paw" | "none";
export type Underfoot = "grass" | "dirt" | "stone" | "wood";

/** The number the shader knows a mark by; 0 is a contact shadow. */
export const MARK = { boot: 1, hoof: 2, shoe: 3, paw: 4, blood: 5, skid: 6, /** past the spray's own two (engine/spray.ts) */ fall: 9, scuff: 10, scratch: 11, heap: 12 } as const;

/** Prints kept at once. Beasts have their own share, so a busy street never rubs out a trail. */
export const PEOPLE = 96;
export const BEASTS = 224;
export const PRINTS = PEOPLE + BEASTS;
/** Seconds a print can be seen on ground that stays dry. */
export const LASTS = { people: 90, beast: 240 };
/** Seconds of the hardest rain that wash a mark away; half as hard takes twice as long. Blood runs first, a scrape holds longest. */
export const SOAK = { print: 26, blood: 16, skid: 34, fall: 90, scuff: 20, scratch: 240, heap: 60 };
export const soakOf = (mark: number) => (mark < MARK.blood ? SOAK.print : SOAK[(Object.keys(MARK) as (keyof typeof MARK)[]).find((k) => MARK[k] === mark) as Exclude<keyof typeof SOAK, "print">]);
/** The scrape a sliding body leaves on each floor. */
const SCRAPE: Record<Underfoot, number> = { grass: MARK.skid, dirt: MARK.skid, stone: MARK.scuff, wood: MARK.scratch };

/** What a creature walks on. */
export function footOf(kind: string, fourLegged: boolean): Foot {
  if (kind === "ghost") return "none";
  if (kind === "deer" || kind === "boar") return "hoof";
  if (kind === "horse") return "shoe";
  return fourLegged || kind === "croc" ? "paw" : "boot";
}

type Shape = { stride: number; apart: number; wide: number; long: number };
const SHAPE: Record<Exclude<Foot, "none">, Shape> = {
  boot: { stride: 0.62, apart: 0.13, wide: 0.115, long: 0.215 },
  hoof: { stride: 0.55, apart: 0.12, wide: 0.15, long: 0.185 },
  shoe: { stride: 0.8, apart: 0.17, wide: 0.17, long: 0.19 },
  paw: { stride: 0.55, apart: 0.13, wide: 0.165, long: 0.185 },
};

export type Walker = { x: number; y: number; z: number; r: number; who?: object; foot?: Foot; hurt?: boolean; /** sliding from a blow, not walking */ thrown?: boolean; /** staggered in another player's game, which does not say how hard a blow threw it: told by how it moves */ led?: boolean; yaw?: number; /** too far off to see what it kicks up */ far?: boolean; /** how deep it stands in water, and whether its feet have gone from under it (engine/wade.ts) */ wade?: number; slip?: boolean; /** seen out of: it leaves marks, but has no body to cast a shadow */ eye?: boolean };
export type Print = { slot: number; mark: number; x: number; z: number; yaw: number; wide: number; long: number; lasts: number; seed: number };

/** A stretch of ground a thrown body has just slid over, going `yaw`; `end` where it came to rest, or where a charge
 * dug its feet in. With `step`, one footfall at a run instead: `light` for a person's. */
export type Slide = { x: number; z: number; yaw: number; speed: number; r: number; under: Underfoot; end: boolean; step?: boolean; light?: boolean; /** a slam this wide (`r`) has landed */ slam?: boolean; /** a dead body has landed, lying along `yaw`, this far across and along (half) */ fall?: { wide: number; long: number } };

/** What a body says of itself, if it does: a foe its death, a boss how high it is, anyone how a blow is moving it; and another player's has a `cid`. */
type Mortal = { alive?: boolean; deadT?: number; kind?: string; def?: { id: string }; y?: number; kx?: number; kz?: number; cid?: string };
/** Seconds from death until the body is down, as each one's own animation has it. */
const LANDS: Record<string, number> = { skeleton: 0.7, boe: 1.6, cookie: 3.1, bram: 3.1, finlay: 3.1 };
const DOWN = 0.52;
/** Beasts roll over: to the right, or these to the left. The rest go straight down. */
const ROLLS: Record<string, number> = { wolf: 1, deer: 1, blackwolf: 1, hound: 1, kennel_hound: 1, horse: 1, boar: -1, rabbit: -1 };

/** Moved by a blow, backwards; its own lunges carry a body forwards. */
const shoved = (m: Mortal, yaw: number) => m.kx !== undefined && m.kz !== undefined && Math.hypot(m.kx, m.kz) > 1 && m.kx * Math.sin(yaw) + m.kz * Math.cos(yaw) < 0;

/** In the air, up on something that is not the ground, or in water, which keeps no mark. */
const aloft = (b: Walker, ground: (x: number, z: number) => number) => Math.abs(b.y - ground(b.x, b.z)) > 0.2 || (b.wade ?? 0) > 0.06;

type Gait = { /** dead, and down */ fell?: boolean; x: number; z: number; at: number; gone: number; left: boolean; n: number; slid?: boolean; /** metres slid so far, the fastest it went, and which way */ run?: number; top?: number; way?: number; /** the one roll all lengths of a slide share, so its lines run on */ grain?: number; /** where and when it last came to rest, and the heap it left */ rest?: { at: number; x: number; z: number; slot?: number }; /** how fast it has been going of late, and seconds it has stood since */ pace?: number; still?: number };

/** Further than this between two looks is a door or a road taken, not a step. */
const LEAP = 2.5;

/** A sliding body's scrape is laid down this many metres at a time. */
const SKID = 0.3;
/** Metres a second backwards that no foe walks, and what it slows to before it has its feet again. */
const FLUNG = 2.6;
const FOOTING = 0.8;
/** The same for another player, who may step back from a foe but never runs back: a dodge turns to face its way. */
const SHOVED = 4;
/** Slid less than this, it only shuffled. */
const SHUFFLE = 0.6;
/** Metres a second at which feet start to throw up ground: anyone's, and a body as heavy as a boss's. */
const RUN = 3.8;
const TREAD = 1.4;
export const HEAVY = 0.8;
/** A beast or a boss stopped short from this fast digs in. */
export const CHARGE = 6.5;

export class Tracks {
  private gaits = new WeakMap<object, Gait>();
  /** Whoever is sliding now, as last seen: one may be taken away before it is seen to stop. */
  private going = new Map<object, Walker>();
  private next = { people: 0, beast: 0 };
  private seed = 0;
  /** Who slid in the last step, for what they throw up (engine/spray.ts). */
  readonly slides: Slide[] = [];

  /** Follows everyone to where they now stand and gives the prints they left on the way, to be drawn over the slots named. */
  step(bodies: readonly Walker[], now: number, under: (x: number, z: number) => Underfoot, ground: (x: number, z: number) => number): Print[] {
    const out: Print[] = [];
    this.slides.length = 0;
    const here = new Set(bodies.map((b) => b.who));
    for (const [who, b] of this.going) {
      const g = this.gaits.get(who)!;
      if (here.has(who) && now - g.at <= 1) continue;
      this.going.delete(who);
      if (now - g.at < 3) this.stop(b, g, g.top ?? 0, now, under, ground, out);
      g.run = g.top = 0;
    }
    for (const b of bodies) {
      if (!b.who || !b.foot || b.foot === "none") continue;
      const g = this.gaits.get(b.who);
      const m = b.who as Mortal;
      const down = m.alive === false && (m.deadT ?? 0) >= (LANDS[m.def?.id ?? m.kind ?? ""] ?? DOWN);
      if (!g || now - g.at > 1 || Math.hypot(b.x - g.x, b.z - g.z) > LEAP) {
        this.gaits.set(b.who, { x: b.x, z: b.z, at: now, gone: 0, left: g?.left ?? false, n: g?.n ?? 0, fell: down });
        continue;
      }
      const light = b.foot === "boot" && b.r < HEAVY;
      const thrown = b.thrown || (!b.slip && shoved(m, b.yaw ?? 0) && !(b.foot === "shoe" && !m.kind) && (m.y ?? b.y) - ground(b.x, b.z) < 0.3);
      const dx = b.x - g.x;
      const dz = b.z - g.z;
      const d = Math.hypot(dx, dz);
      const dt = now - g.at;
      g.at = now;
      g.x = b.x;
      g.z = b.z;
      if (!down) g.fell = false;
      else if (!g.fell) {
        g.fell = true;
        this.fall(b, m, under, ground, out);
      }
      if (dt <= 0) continue;
      if (g.run && (d / dt < FOOTING || !(thrown || g.slid))) {
        if (this.going.delete(b.who)) this.stop(b, g, g.top ?? 0, now, under, ground, out);
        g.run = g.top = 0;
      }
      if (thrown || g.slid) g.pace = 0;
      else if (d / dt > 1.5) {
        g.pace = (g.pace ?? 0) + (d / dt - (g.pace ?? 0)) * Math.min(1, dt * 10);
        g.still = 0;
        g.way = Math.atan2(dx, dz);
      } else if ((g.still = (g.still ?? 0) + dt) > 0.08) {
        // a moment's standing, so that a late message about someone else's foe is not taken for one
        if ((g.pace ?? 0) > CHARGE && !light && !b.far) this.stop(b, g, g.pace ?? 0, now, under, ground, out);
        g.pace = 0;
      }
      if (d < 1e-4) continue;
      g.gone += d;
      if (b.led || m.cid) {
        const back = -(dx * Math.sin(b.yaw ?? 0) + dz * Math.cos(b.yaw ?? 0)) / dt;
        g.slid = !b.slip && back > (g.slid ? FOOTING : m.cid ? SHOVED : FLUNG) && back * dt > d * 0.5;
      }
      if (thrown || g.slid) {
        // one long scrape laid end over end, as wide as the body is heavy
        if (g.gone < SKID) continue;
        const long = g.gone;
        g.gone = 0;
        // its last crawl is still the same slide
        if (g.grain === undefined || (!g.run && d / dt >= FOOTING)) g.grain = this.roll();
        g.run = (g.run ?? 0) + long;
        g.top = Math.max(g.top ?? 0, d / dt);
        g.way = Math.atan2(dx, dz);
        if (g.run > SHUFFLE) this.going.set(b.who, { ...b });
        const soft = under(b.x, b.z);
        if (aloft(b, ground)) continue;
        if (d / dt >= FOOTING) this.slides.push({ x: b.x, z: b.z, yaw: g.way, speed: d / dt, r: b.r, under: soft, end: false });
        out.push({ slot: this.slot("beast"), mark: SCRAPE[soft], x: b.x - dx / d * long / 2, z: b.z - dz / d * long / 2, yaw: Math.atan2(dx, dz), wide: 0.62 * b.r, long: long * 0.62, lasts: LASTS.people, seed: g.grain! });
        continue;
      }
      const s = SHAPE[b.foot];
      const big = Math.min(1.5, Math.max(0.55, b.r / 0.5));
      // faster is further apart: a bolting deer's prints say that it bolted
      const stride = s.stride * big * (1 + Math.min(8, d / dt) * 0.16);
      if (g.gone < stride) continue;
      g.gone = 0;
      g.left = !g.left;
      g.n++;
      // in the air, or up on something that is not the ground
      if (aloft(b, ground)) continue;
      const soft = under(b.x, b.z);
      const yaw = Math.atan2(dx, dz);
      const side = (g.left ? 1 : -1) * s.apart * big;
      const share = b.foot === "boot" ? "people" : "beast";
      if (!b.far && (g.pace ?? 0) > (b.r < HEAVY ? RUN : TREAD)) this.slides.push({ x: b.x + Math.cos(yaw) * side, z: b.z - Math.sin(yaw) * side, yaw, speed: g.pace ?? 0, r: b.r, under: soft, end: false, step: true, light });
      if (soft === "grass" || soft === "dirt")
        out.push({ slot: this.slot(share), mark: MARK[b.foot], x: b.x + Math.cos(yaw) * side, z: b.z - Math.sin(yaw) * side, yaw, wide: s.wide * big, long: s.long * big, lasts: LASTS[share], seed: this.roll() });
      // blood shows on any floor
      if (b.hurt && g.n % 2 === 0) {
        const r = 0.15 + 0.1 * this.roll();
        out.push({ slot: this.slot("beast"), mark: MARK.blood, x: b.x - Math.cos(yaw) * side * 0.6, z: b.z + Math.sin(yaw) * side * 0.6, yaw: this.roll() * 6.28, wide: r, long: r * 1.25, lasts: LASTS.beast, seed: this.roll() });
      }
    }
    return out;
  }

  /** A slide or a charge ends: what it throws up, and on soft ground the earth it pushed ahead of it. */
  private stop(b: Walker, g: Gait, speed: number, now: number, under: (x: number, z: number) => Underfoot, ground: (x: number, z: number) => number, out: Print[]) {
    if (aloft(b, ground)) return;
    const soft = under(b.x, b.z);
    const way = g.way ?? 0;
    // a slide that catches and goes on is one slide: its heap is pushed along, not left behind
    const on = g.rest && now - g.rest.at < 1 && Math.hypot(b.x - g.rest.x, b.z - g.rest.z) < LEAP ? g.rest : undefined;
    // after a stall the heap is there, but its dust has long settled
    if (!on && now - g.at <= 1) this.slides.push({ x: b.x, z: b.z, yaw: way, speed, r: b.r, under: soft, end: true });
    g.rest = { at: now, x: b.x, z: b.z, slot: on?.slot };
    if (soft !== "grass" && soft !== "dirt") return;
    g.rest.slot ??= this.slot("beast");
    const big = b.r * (0.7 + 0.5 * Math.min(1, speed / 9));
    out.push({ slot: g.rest.slot, mark: MARK.heap, x: b.x + Math.sin(way) * big * 0.35, z: b.z + Math.cos(way) * big * 0.35, yaw: way, wide: big * 1.15, long: big, lasts: LASTS.people, seed: this.roll() });
  }

  /** People go down on their backs, behind where they stood; beasts on their side. */
  private fall(b: Walker, m: Mortal, under: (x: number, z: number) => Underfoot, ground: (x: number, z: number) => number, out: Print[]) {
    const yaw = b.yaw ?? 0;
    const back = b.foot === "boot" && !m.def ? 1.15 * b.r : 0;
    const side = 0.6 * b.r * (ROLLS[m.kind ?? ""] ?? 0);
    const x = b.x - Math.sin(yaw) * back + Math.cos(yaw) * side;
    const z = b.z - Math.cos(yaw) * back - Math.sin(yaw) * side;
    // off a ledge, or on something that is not the ground
    if (Math.abs(b.y - ground(b.x, b.z)) > 0.3 || Math.abs(ground(x, z) - ground(b.x, b.z)) > 0.6) return;
    const soft = under(x, z);
    const wide = b.r * 1.1;
    const long = b.r * 1.65;
    this.slides.push({ x, z, yaw, speed: 0, r: b.r, under: soft, end: false, fall: { wide, long } });
    if (soft === "grass" || soft === "dirt") out.push({ slot: this.slot("beast"), mark: MARK.fall, x, z, yaw, wide: wide * 1.25, long: long * 1.2, lasts: LASTS.people, seed: this.roll() });
  }

  /** The oldest of its share gives way. */
  private slot(share: "people" | "beast") {
    const i = this.next[share]++;
    return share === "people" ? i % PEOPLE : PEOPLE + (i % BEASTS);
  }

  /** Not the game's own dice. */
  private roll() {
    const s = Math.sin(++this.seed * 12.9898) * 43758.5453;
    return s - Math.floor(s);
  }
}
