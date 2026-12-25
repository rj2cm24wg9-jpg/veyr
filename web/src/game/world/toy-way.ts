import { CHEST } from "../systems/shelter-lead";
import { AIM, BOX, wayTo } from "../systems/toy-lead";
import { CREEK } from "./layout";

/**
 * What the interface asks of the first leads: where things lie, and which way they are from the player. The marks in the world are
 * toy-find.ts. Kept apart from it so that the title screen, which carries the interface, need not fetch three.js to appear.
 */

/** On the verge between where a new character wakes and the noticeboard, clear of the market and of every villager's spot. */
export const TOY = { x: 3.1, z: -19.5 } as const;

export type Spot = { x: number; z: number };
const at = (x: number, z: number): Spot => ({ x, z });
/** on the creek's bank, as overworld.ts sets its flint */
const creek = (x: number, off: number): Spot => {
  const [cx, cz] = CREEK.reduce((a, b) => (Math.abs(b[0] - x) < Math.abs(a[0] - x) ? b : a));
  return at(cx, cz + off);
};
/** Where the leads point, as the world places these things (scripts/first-pick.mjs holds them to the world's own). */
export const SPOTS = {
  chest: [at(CHEST.x, CHEST.z)],
  flint: [creek(-6, -3.2), creek(13, 3.4), creek(-24, -3.4), creek(30, -3.2)],
  wood: [at(-9, 35), at(10.5, 37), at(-13, 61)],
  fibre: [at(8, 24), at(-6.5, 31.5), at(-16, 52)],
  make: [at(6.6, 14.3)],
  stone: [at(15, 55), at(-25, 75)],
} as const;

/** What the lead is after, and where the player last looked from: the interface writes the first half, the world the second. */
export const lead = {
  lies: false, seeking: false, listening: false, goal: null as Spot | null,
  eye: new Float32Array(16), seen: -Infinity, ground: (_x: number, _z: number) => 0, changed: () => {},
};

export function setToy(v: { lies: boolean; seeking: boolean; goal: Spot | null; listening: boolean }) {
  Object.assign(lead, v);
  lead.changed();
}
/** Is somebody here within reach of the soldier while it lies there to be found? */
export const toyBy = (x: number, z: number) => lead.lies && Math.hypot(x - TOY.x, z - TOY.z) < 3;

/**
 * Where the soldier, the box and the nearest of `spots` are from the player, on the last frame drawn; null when none has been
 * drawn lately.
 */
export function toyWay(view: { first: boolean; wide: boolean }, now: number, spots: readonly Spot[] = []) {
  if (now - lead.seen > 1500) return null;
  const sight = view.first ? null : { ground: lead.ground, side: view.wide ? AIM.side : 0 };
  const near = spots.map((p) => ({ ...wayTo(lead.eye, p, sight), at: p })).sort((a, b) => a.dist - b.dist)[0];
  return { toy: wayTo(lead.eye, TOY, sight), box: wayTo(lead.eye, BOX, sight), goal: near };
}
