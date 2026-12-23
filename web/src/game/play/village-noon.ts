import { SUPPER } from "../world/hearthfen-closing.ts";
import type { Pt } from "./village-dusk.ts";

/**
 * Hearthfen's midday: when work stops, who sits where to eat, and what is said. Moved by play/crowd.ts. The first six
 * people, all the Low tier has, fill the two benches of the supper table; the rest take the bench by the road or stand
 * about in two groups. Cosmetic and per client like the rest of their day: nobody's food is made, bought or used up.
 */

/** they put down their work between NOON and NOON + NOON_SPREAD, and take it up again after BACK in the same order */
export const NOON = 12, NOON_SPREAD = 0.15, BACK = 13.2;
/** nobody sets out to eat later than this: somebody whose clock was put back has already been */
export const NOON_LAST = 12.6;
export const isMidday = (hour: number) => hour >= NOON && hour < BACK + NOON_SPREAD;

export type Place = { x: number; z: number; face: number; /** a seat, and where they stand to step in to it and out of it */ from?: Pt };

/** a place in a piece of furniture's own metres; the frame is the one world/props.ts builds with */
function at(f: { x: number; z: number; yaw: number }, u: number, v: number): Pt {
  const c = Math.cos(f.yaw), s = Math.sin(f.yaw);
  return { x: f.x + u * c + v * s, z: f.z - u * s + v * c };
}
/** a seat `v` metres off the middle, stepped in to from `out` metres off it, looking along `face` */
const seat = (f: { x: number; z: number; yaw: number }, u: number, v: number, out: number, face: number): Place => ({ ...at(f, u, v), face, from: at(f, u, out) });
/** the benches of world/hearthfen-supper.ts: near side looks across the table one way, far side the other */
const near = (u: number) => seat(SUPPER, u, -0.8, -1.55, SUPPER.yaw);
const far = (u: number) => seat(SUPPER, u, 0.8, 1.55, SUPPER.yaw + Math.PI);
/** the plain bench beside the road (world/overworld.ts) */
const BENCH = { x: 3.8, z: -9.5, yaw: -0.4 };
const ring = (x: number, z: number, i: number, n: number): Place => {
  const a = (i / n) * Math.PI * 2 + 0.6;
  return { x: x + Math.sin(a) * 1.05, z: z + Math.cos(a) * 1.05, face: a + Math.PI };
};
const bell = (i: number) => ring(-0.8, 4.6, i, 4), north = (i: number) => ring(1, 17.8, i, 4);

/** By job id (play/village-life.ts). */
export const PLACES: Record<string, Place> = {
  "stall-sweeper": near(0),
  "gossip-a": far(-0.78),
  "gossip-b": near(-0.78),
  "well-carrier": far(0),
  "south-bed": near(0.78),
  "road-walker": far(0.78),
  "smithy-sweeper": seat(BENCH, -0.42, 0, 0.7, BENCH.yaw),
  "lane-carrier": seat(BENCH, 0.42, 0, 0.7, BENCH.yaw),
  "bell-a": bell(0),
  "bell-b": bell(1),
  "west-bed": bell(2),
  "east-bed": bell(3),
  "bench-a": north(0),
  "bench-b": north(1),
  "north-walker": north(2),
  "gate-sweeper": north(3),
};

/** Said to you as you come by, on their way to eat or while they do. Plain good-days: no quest or story news. */
export const NOON_LINES = ["Good midday to you.", "Work'll keep an hour.", "Bread's still warm.", "Off your feet a while, too?", "Good broth today.", "Midday already!"];
/** Said to each other: the one sitting down, and somebody there before them. */
export const SIT_LINES = ["Budge up.", "Midday, all.", "Any left for me?", "My poor feet."];
export const REPLY_LINES = ["There you are.", "Good midday. Sit, sit.", "Saved you some.", "Late again!"];

/** The named people's midday versions of their greeting. */
export const NOON_HAILS: Record<string, string[]> = {
  tanic: ["Good midday. Have you eaten?", "Come over, if you've a moment."],
  mara: ["Midday. The iron won't wait for me.", "Mind the sparks."],
  penn: ["Good midday. Honey with your bread?", "Slow and quiet by the hives."],
  bramble: ["Midday. All quiet.", "Eat while it's quiet."],
  sera: ["Good midday.", "Good hunting."],
  corrin: ["Midday! Have a look while it's slow.", "Fair prices today."],
  child1: ["I ate mine already!", "Can't catch me!"],
  child2: ["I'm still hungry!", "Wait for me!"],
  v1: ["Good midday.", "Well met."],
  v2: ["Midday already?", "Hello there."],
  v3: ["Good midday to you.", "Sit a while, if you like."],
};
