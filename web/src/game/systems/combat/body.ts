/**
 * BODY-01: how a foe's body moves, is shoved, and where its blows land. Pure arithmetic: no scene, no clock.
 *
 * `takes` is the share of a shove a foe takes (Cfg.mass in play/mobs.ts): 1 is a man or a wolf, 0.3 a brute, 1.4 a
 * ghost. Heavier bodies (a smaller share) also start, stop and turn more slowly.
 *
 * The rule for blows: the mark on the ground and the test for who is struck are the same Mark, fixed the moment the
 * wind-up ends. What the player sees is what hits.
 */
export type XZ = { x: number; z: number };

const clamp = (v: number, lo: number, hi: number) => Math.min(hi, Math.max(lo, v));

// ---------------------------------------------------------------- movement

/** Speeding up, slowing down (m/s²) and turning (as a share of a man's) for a body of this weight. */
export function heft(takes: number) {
  const k = clamp(takes, 0.2, 1.4);
  return { accel: 5 + 15 * k, brake: 9 + 17 * k, turn: clamp(0.45 + 0.55 * k, 0.5, 1.1) };
}

/** Moves velocity `v` toward the wanted one, no faster than the body can gain or shed speed. Mutates and returns `v`. */
export function drive(v: XZ, wantX: number, wantZ: number, takes: number, dt: number): XZ {
  const h = heft(takes);
  const dx = wantX - v.x;
  const dz = wantZ - v.z;
  const d = Math.hypot(dx, dz);
  // slowing, or turning back on itself, uses the brakes
  const slowing = wantX * v.x + wantZ * v.z < 0 || Math.hypot(wantX, wantZ) < Math.hypot(v.x, v.z);
  const step = (slowing ? h.brake : h.accel) * dt;
  const k = d <= step || d < 1e-6 ? 1 : step / d;
  v.x += dx * k;
  v.z += dz * k;
  return v;
}

// ---------------------------------------------------------------- collision

export type Ground = {
  /** ground no body may stand on: deep water, a cliff, the edge of the land */
  blocked: (x: number, z: number) => boolean;
  /** pushes a circle out of every wall, rock and trunk it overlaps */
  resolve: (x: number, z: number, r: number) => XZ;
};

/**
 * Carries a body from one spot to another in steps shorter than itself, so that no charge passes through a thin wall;
 * where the ground ahead is barred it slides along the edge instead of stopping dead. `struck` is how much of the way
 * was lost to something solid, 0 to 1.
 */
export function travel(at: XZ, dx: number, dz: number, r: number, g: Ground): { x: number; z: number; struck: number } {
  const len = Math.hypot(dx, dz);
  let { x, z } = at;
  const n = clamp(Math.ceil(len / Math.max(0.12, r * 0.6)), 1, 12);
  const sx = dx / n;
  const sz = dz / n;
  for (let i = 0; i < n; i++) {
    let nx = x + sx;
    let nz = z + sz;
    if (len > 0 && g.blocked(nx, nz)) {
      if (!g.blocked(nx, z)) nz = z;
      else if (!g.blocked(x, nz)) nx = x;
      else {
        nx = x;
        nz = z;
      }
    }
    const o = g.resolve(nx, nz, r);
    x = o.x;
    z = o.z;
  }
  const made = len > 1e-6 ? ((x - at.x) * dx + (z - at.z) * dz) / (len * len) : 1;
  return { x, z, struck: clamp(1 - made, 0, 1) };
}

/**
 * How far this body steps aside this frame so that it does not stand inside the others. Two foes share the gap by
 * weight; `solid` ones (a player, who is never moved by a foe) leave all of it to this body.
 */
export type Body = XZ & { r: number; takes: number; id?: number; solid?: boolean };
export function partFrom(self: Body, others: readonly Body[], dt: number): XZ {
  let px = 0;
  let pz = 0;
  for (const o of others) {
    const need = self.r + o.r;
    let dx = self.x - o.x;
    let dz = self.z - o.z;
    let d = Math.hypot(dx, dz);
    if (d >= need) continue;
    if (d < 1e-4) {
      // exactly on one spot: opposite sides, by number, weight or size, so they do not move as one
      dx = Math.sign((self.id ?? 0) - (o.id ?? 0) || self.takes - o.takes || self.r - o.r) || 1;
      dz = 0;
      d = 1;
      px += dx * need * (o.solid ? 1 : self.takes / (self.takes + o.takes || 1));
      continue;
    }
    const share = o.solid ? 1 : self.takes / (self.takes + o.takes || 1);
    const gap = need - d;
    px += (dx / d) * gap * share;
    pz += (dz / d) * gap * share;
  }
  // eased, and never a jump: a crowd loosens, it does not explode
  const k = 1 - Math.exp(-dt * 14);
  const l = Math.hypot(px, pz) * k;
  const cap = 4 * dt * clamp(self.takes, 0.3, 1); // a brute shuffles, a wolf skips aside
  const s = l > cap ? (cap / l) * k : k;
  return { x: px * s, z: pz * s };
}

// ---------------------------------------------------------------- knock-back

/** How a shove dies away on the ground: it halves about every 0.13 s, and is all but spent in half a second. */
export const SHOVE_DECAY = 5.5;
/** A falling body slides a little further. */
export const FALL_DECAY = 4;

const FAMILY_SHOVE: Record<string, number> = { mace: 1.35, greatsword: 1.3, axe: 1.2, staff: 1.1, dagger: 0.7, bow: 0.6 };

/** Speed (m/s) a blow gives the body it lands on. */
export function shove(o: { heavy: boolean; takes: number; family?: string; fire?: boolean; kills?: boolean }): number {
  const base = o.heavy ? 6.5 : 2.6;
  return base * (o.fire ? 0.5 : (FAMILY_SHOVE[o.family ?? ""] ?? 1)) * clamp(o.takes, 0, 1.4) * (o.kills ? 1.5 : 1);
}

/** The most speed blows may stack up to on one body, so that three players cannot launch a wolf over a hill. */
export const SHOVE_MAX = 9;

export function addShove(k: XZ, from: XZ, at: XZ, speed: number): XZ {
  const dx = at.x - from.x;
  const dz = at.z - from.z;
  const l = Math.hypot(dx, dz) || 1;
  k.x += (dx / l) * speed;
  k.z += (dz / l) * speed;
  const s = Math.hypot(k.x, k.z);
  if (s > SHOVE_MAX) {
    k.x *= SHOVE_MAX / s;
    k.z *= SHOVE_MAX / s;
  }
  return k;
}

/** Bosses are rooted: a heavy blow rocks one back a hand's breadth, a light one barely, and none while it commits. */
export const BOSS_TAKES = 0.22;

// ---------------------------------------------------------------- where a blow lands

/** What an attack covers: 0 ring, 1 cone, 2 lane (length `size`, half-width `width`). */
export type Reach = { shape: 0 | 1 | 2; size: number; half: number; width: number; /** a weapon's thrust: nothing touches the ground */ thrust?: boolean };
/** A Reach set down on the ground. */
export type Mark = Reach & { x: number; z: number; yaw: number };

type Blow = { shape: 0 | 1 | 2; size: number; half?: number; width?: number; lunge: number; active: number; ground?: boolean; target?: boolean };

/** How far (m) a lunge carries a body while the blow is live, stepped as the game steps it. */
export function lungeTravel(lunge: number, active: number): number {
  if (lunge <= 0) return 0;
  let k = 0;
  let d = 0;
  for (let t = 0; t < active - 1e-6; t += 1 / 60) {
    k = Math.min(lunge, k + lunge * 8 / 60);
    d += k / 60;
    k *= Math.exp(-2 / 60);
  }
  return d;
}

/** How near a body must come for a charge or a pounce to strike by touch. */
export const touch = (radius: number) => radius + 0.75;

/**
 * The ground an attack truly covers. These are the bounds the game has always struck within (they were wider than the
 * mark it drew); the mark is now drawn from them. A lunge adds the way it carries the attacker; a `body` attack is the
 * lane its body sweeps.
 */
export function reachOf(a: Blow, radius: number, body: boolean): Reach {
  const go = a.ground || a.target ? 0 : lungeTravel(a.lunge, a.active);
  if (body) return { shape: 2, size: go + touch(radius), half: 0, width: touch(radius) };
  if (a.shape === 0) return { shape: 0, size: a.size + 0.3, half: 0, width: 0 };
  if (a.shape === 1) return { shape: 1, size: a.size * 0.85 + 0.3 + go, half: Math.min(Math.PI, (a.half ?? 0.6) + 0.3), width: 0 };
  return { shape: 2, size: a.size * 0.9 + go, half: 0, width: (a.width ?? 0.7) + 0.35, thrust: true };
}

/** Whether someone standing at `p` is on the mark. */
export function onMark(m: Mark, p: XZ): boolean {
  const dx = p.x - m.x;
  const dz = p.z - m.z;
  const d = Math.hypot(dx, dz);
  if (m.shape === 0) return d <= m.size;
  if (m.shape === 1) {
    const a = Math.atan2(dx, dz) - m.yaw;
    return d <= m.size && (d < 0.05 || Math.abs(Math.atan2(Math.sin(a), Math.cos(a))) <= m.half);
  }
  const fx = Math.sin(m.yaw);
  const fz = Math.cos(m.yaw);
  const along = dx * fx + dz * fz;
  return along >= 0 && along <= m.size && Math.abs(dx * fz - dz * fx) <= m.width;
}
