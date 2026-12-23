/**
 * The archery target: six arrows to an end, scored by the ring each one stands in. Arrows fall as they fly, so from farther
 * back you hold higher, and a full draw flies flatter. Practice only: it pays no experience, coin or marks.
 */
export const TARGET = {
  /** the painted face: its middle's height, how far it stands before the piece's own middle, and its edge */
  high: 1.32, face: 0.4, edge: 0.59,
  arrows: 6,
  /** nearer than this an arrow sticks but does not count; farther than `far` nothing carries */
  near: 6, far: 24,
  /** an arrow passing this close was meant for it, and counts as a miss */
  meant: 1.5,
  /** metres a second for a quick loose and for a full draw */
  quick: 36, full: 50,
} as const;
const RINGS: readonly (readonly [radius: number, points: number])[] = [[0.1, 10], [0.24, 8], [0.42, 5], [TARGET.edge, 2]];
export const ringPoints = (off: number) => RINGS.find(([r]) => off <= r)?.[1] ?? 0;
export const ringName = (points: number) => ({ 10: "Gold", 8: "Inner", 5: "Red", 2: "Outer" } as Record<number, string>)[points] ?? "Miss";

/** An archer from the target's middle, in the world's axes: eye height is above the ground the target stands on. */
export type Archer = { x: number; z: number; eye: number; yaw: number; pitch: number };
/** Where an arrow meets the face: `u` across (to the archer's right) and `v` up from its middle, `d` the metres flown, `drop` how far it fell. */
export type Shot = { u: number; v: number; d: number; drop: number; points: number };

/**
 * An arrow loosed along the archer's sight at a target facing `facing`. Null when it was not meant for it: from behind, from
 * beyond its carry, or wide. `byEye` is false in third person, where the height is found for them and the line half corrected.
 * `stray` is two numbers from -1 to 1.
 */
export function shootTarget(a: Archer, facing: number, full: boolean, byEye: boolean, stray: readonly [number, number]): Shot | null {
  const nx = Math.sin(facing), nz = Math.cos(facing);
  const out = a.x * nx + a.z * nz - TARGET.face, along = a.x * nz - a.z * nx;
  const level = Math.hypot(out, along);
  if (out < 0.5 || level > TARGET.far) return null;
  const dx = Math.sin(a.yaw), dz = Math.cos(a.yaw);
  const toward = -(dx * nx + dz * nz);
  if (toward < 0.35) return null; // away from it, or so far aslant that it would skid off
  const d = out / toward;
  let u = along + (dx * nz - dz * nx) * d;
  const t = d / (full ? TARGET.full : TARGET.quick), drop = 4.9 * t * t;
  let v = a.eye - Math.tan(a.pitch) * d - drop - TARGET.high;
  // before the hand's own waver, which it is no fault of the aim to have
  if (Math.hypot(u, byEye ? v : 0) > TARGET.meant) return null;
  const waver = (byEye ? (full ? 0.02 : 0.05) : full ? 0.12 : 0.2) * Math.min(1.8, d / 8);
  if (!byEye) { u *= 0.3; v = 0; }
  u += stray[0] * waver;
  v += stray[1] * waver;
  return { u, v, d, drop, points: ringPoints(Math.hypot(u, v)) };
}

/** What the archer is told as it lands: the ring and, short of gold, which way it was out. */
export function shotWord(s: Pick<Shot, "u" | "v" | "points">) {
  const way = Math.abs(s.v) >= Math.abs(s.u) ? (s.v < 0 ? "low" : "high") : s.u < 0 ? "left" : "right";
  const ring = s.points ? `${ringName(s.points)} ${s.points}` : ringName(0);
  return s.points === 10 ? ring : `${ring}, ${way}`;
}

export type End = { shots: number[]; total: number };
export const newEnd = (): End => ({ shots: [], total: 0 });
export const endOver = (e: End) => e.shots.length >= TARGET.arrows;
/** Counts a shot; answers whether that was the end's last. */
export function score(e: End, points: number): boolean {
  e.shots.push(points);
  e.total += points;
  return endOver(e);
}

/** The best end out of 60, and the farthest gold in metres. */
export type Archery = { best: number; gold: number };
export function targetLabel(e: End | null, stuck: number, best: Archery | undefined, bow: boolean) {
  if (e?.shots.length) return endOver(e) ? `Pull the arrows · ${e.total} of 60` : `Start again · arrow ${e.shots.length} of ${TARGET.arrows}, ${e.total} points`;
  if (stuck) return "Pull the arrows";
  return best?.best ? `Archery target · best end ${best.best}` : bow ? "Archery target · six paces back" : "Archery target · bring a bow";
}
export function targetTally(best: Archery | undefined) {
  if (!best?.best) return "Six arrows to an end, from six paces or more. The farther back, the more they fall: hold higher.";
  return `Best end: ${best.best} of 60. ${best.gold ? `Farthest gold: ${best.gold} metres.` : "No gold yet."}`;
}
