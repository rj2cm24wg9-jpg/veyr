import type { LoopMark } from "../systems/first-loop.ts";

/** Any gathering spot of the world's. A spent one shrinks to about a third; a felled tree leaves its shared, instanced canopy. */
export type Spot = { item: string; x: number; z: number; mesh?: { scale: { x: number }; instanceMatrix?: { array: ArrayLike<number> } }; seam?: unknown };

function spent(n: Spot): boolean {
  if (!n.mesh) return false;
  const a = n.mesh.instanceMatrix?.array;
  if (!a) return n.mesh.scale.x < 0.7;
  for (let i = 0; i + 15 < a.length; i += 16) {
    // the tree standing here, by its place; felled, its matrix has no size left
    if (Math.abs(a[i + 12] - n.x) < 0.01 && Math.abs(a[i + 14] - n.z) < 0.01) return a[i] === 0 && a[i + 1] === 0 && a[i + 2] === 0;
  }
  return false;
}

export function nearestSpot(nodes: readonly Spot[], item: string, x: number, z: number): Spot | null {
  let best: Spot | null = null, bd = Infinity;
  for (const n of nodes) {
    if (n.item !== item || n.seam) continue;
    const d = Math.hypot(n.x - x, n.z - z);
    if (d < bd && !spent(n)) { bd = d; best = n; }
  }
  return best;
}

// the interface says what to point at; the world, built later or rebuilt, listens
let want: LoopMark = null;
let hear: ((m: LoopMark) => void) | null = null;
export function setLoopMark(m: LoopMark) { if (m !== want) { want = m; hear?.(m); } }
/** Where the game's objective is from the player: a compass angle in the world and metres. The world knows where the player is. */
export type LoopGoal = { ang: number; dist: number };
let goal: LoopGoal | null = null;
export function setLoopGoal(g: LoopGoal | null) { goal = g; }
/** The newest goal, once: null when nothing new has been said. */
export function takeLoopGoal() { const g = goal; goal = null; return g; }

/** What the village hangs by the board for a character who has answered it: Sera's hide, Mara's lantern, Old Penn's honey, Cookie's hat, Captain Bramble's watch-fire. */
export type Keepsake = "hide" | "lantern" | "honey" | "hat" | "fire";
const hung = new Map<Keepsake, boolean>(), hearHung = new Map<Keepsake, (v: boolean) => void>();
export function setHung(k: Keepsake, v: boolean) { if (v !== !!hung.get(k)) { hung.set(k, v); hearHung.get(k)?.(v); } }
export function onHung(k: Keepsake, f: (v: boolean) => void) { hearHung.set(k, f); f(!!hung.get(k)); }

/** Mara's anvil (world/overworld.ts puts her smithy at 10.5, 7.5, turned a quarter): where a freshly made sword is shown off. */
export const ANVIL = { x: 10.7, z: 8.1 } as const;
let fitted = false, hearFitted: ((v: boolean) => void) | null = null;
export function setFitting(v: boolean) { if (v !== fitted) { fitted = v; hearFitted?.(v); } }
export function onFitting(f: (v: boolean) => void) { hearFitted = f; f(fitted); }

export function onLoopMark(f: (m: LoopMark) => void) { hear = f; f(want); }

/** Where the wooden waymarks to Cookie's castle stand: on the verge of the north road (world/layout.ts PATH_MAIN), south first. */
export const WAYMARKS = [{ x: 7.6, z: 45 }, { x: -2.6, z: 72 }, { x: 7, z: 101 }, { x: -0.2, z: 141 }] as const;
let way = false, hearWay: ((v: boolean) => void) | null = null;
export function setWaymark(v: boolean) { if (v !== way) { way = v; hearWay?.(v); } }
export function onWaymark(f: (v: boolean) => void) { hearWay = f; f(way); }
