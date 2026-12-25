import { type CaveDef, CAVES } from "../data/caves.ts";
import { ENCOUNTERS } from "../data/encounters.ts";
import { FINDS } from "../data/explore.ts";
import { SEAMS, VEINS } from "../data/mining.ts";
import { NIGHT_SLOTS } from "../data/night.ts";
import { DIGGING } from "../data/second-bell.ts";
import { CACHE_DEFS } from "../data/world.ts";
import { STATIONS } from "../data/zones.ts";
import type { Cell } from "./digField.ts";
import { cellKey } from "./digField.ts";
import { wiredLandmarkPlacements } from "./landmark-placement.ts";
import { GATE, HILL, VILLAGE } from "./layout.ts";
import { protectedVolumeIds } from "./protectedVolumes.ts";

/** Protected places rest on this much ground, so nothing ever hangs over a dug-out foundation. */
export const FOOTING = 8;
type Site = {
  height: (x: number, z: number) => number;
  water: (x: number, z: number) => number;
  plot: (x: number, z: number, pad: number) => boolean;
  /** Has the Green Gate been opened? */
  gate: () => boolean;
  /** Trees that only some presets draw: their ground is kept on every one, as a hole dug on Low is still there on High. */
  trees?: () => readonly { x: number; z: number; scale: number }[];
};

const reason = (id: string) => /^(route|road|path|street|lane|track)/.test(id) || /road|route|path/.test(id) ? "This road must be kept whole."
  : /^bridge/.test(id) ? "The bridge stands on this ground."
  : /foundation|castle|gate|structure|settlement/.test(id) ? "Walls stand on this ground."
  : "This place is not to be broken.";

/** The keep and its yard: nothing under them may be hollowed out, however deep. */
export const CASTLE_GROUND = 28;
/** Boss grounds, quest sites and the castle are whole all the way down; a road or a house only rests on its footing. */
const WHOLE = /^(boss|quest|castle)/;

/** The Green Gate's wall crosses the whole country. No old hollow runs beneath it, so there is no way round the seal by accident. */
export const wallGround = (i: number, l: number) => i >= GATE.x - 3 - Number(Math.abs(l + 0.5) < 11) && i < GATE.x + 3 + Number(Math.abs(l + 0.5) < 11);

/** Small things people come to find, and nothing solid holds up: each keeps the ground it stands on, a few metres deep. */
const STAND = 4;
const here = (s: { zone: string }) => s.zone === "over";
/**
 * What the ready-made sets (meshy20.ts, meshy-env01.ts, `loadWorldProp` in Game.ts) put on ground that is free otherwise, and flax: x, z,
 * radius. Some have no collider and most are left out on Low, so nothing else would keep their ground there, and the words must make sense
 * where nothing is to be seen.
 */
const ROOTS = "Old roots hold this ground.";
const PROPS: Readonly<Record<string, readonly (readonly [number, number, number])[]>> = {
  // the first three stand on a mound of their own, two metres round
  [ROOTS]: [[-34, 22, 2.5], [28, -20, 2.5], [-16, 32, 2.2], [-48, 70, 1.2], [-60, 32, 1.2]],
  "Old stones hold this ground.": [
    [-9, 35, 1.2], [-15, 29, 1.2], [15, 30, 1.2], [20, 36, 1.2], [58, 24, 1.4], [-30, 140, 2.6], [17.7, 56.1, 1.6],
    [92, -11, 1], [99, -18, 1], [90, -19, 1], [89, -13, 1], [97, -21, 1], [88, 8, 1], [84, 14, 1], [94, -13, 1], [92, -16, 1], [95, -11, 1],
    [98, -16, 1], [93, -20, 1], [96, -14, 1], [99, -13, 1],
  ],
  "A badger lives under this ground.": [[44.2, 64.6, 1], [-31, 120.5, 1]],
  "Flax grows on this ground.": [[11, 76, 1.2], [25, 92, 1.2]],
};
/** Where the night's creatures come from (haunts.ts dresses the middle of each group's places): webs on posts, graves, a den, a cold camp. */
const LAIRS = [...new Set(NIGHT_SLOTS.filter(here).map((s) => s.group))].map((g) => {
  const at = NIGHT_SLOTS.filter((s) => here(s) && s.group === g);
  return { x: at.reduce((a, s) => a + s.x, 0) / at.length, z: at.reduce((a, s) => a + s.z, 0) / at.length };
});
const STANDS: readonly { x: number; z: number; r: number; why: string }[] = [
  ...STATIONS.filter((s) => here(s) && s.kind === "cook").map(({ x, z }) => ({ x, z, r: 2.6, why: "A campfire stands on this ground." })),
  ...FINDS.filter(here).map(({ x, z, kind }) => ({ x, z, r: 1.4, why: kind === "stone" ? "An old stone stands on this ground." : "Somebody hid a box here." })),
  ...CACHE_DEFS.filter(here).map(({ x, z }) => ({ x, z, r: 1.4, why: "Somebody hid a box here." })),
  ...VEINS.filter(here).map(({ x, z }) => ({ x, z, r: 2.6, why: "The rockfall rests on this ground." })),
  // every block their rock reaches over: once mined out it is gone for a while, and then stands there again
  ...SEAMS.filter(here).map(({ x, z, face }) => ({ x, z, r: face ? 1.8 : 2, why: "This seam grows back. Dig beside it." })),
  ...ENCOUNTERS.filter((e) => here(e) && e.kind === "cart").map(({ x, z }) => ({ x, z, r: 1.9, why: "A cart stands on this ground." })),
  // the boulders round a cave's mouth, and the ground before it where one comes back out
  ...(CAVES as readonly CaveDef[]).filter((c) => c.host === "over").map((c) => ({ x: c.x + Math.sin(c.yaw) * 0.6, z: c.z + Math.cos(c.yaw) * 0.6, r: 7, why: "The cave's mouth rests on this ground." })),
  ...wiredLandmarkPlacements().filter((p) => p.region === "hearthfen").map(({ x, z, scale }) => ({ x, z, r: 1.6 * scale, why: "An old stone stands on this ground." })),
  ...Object.entries(PROPS).flatMap(([why, at]) => at.map(([x, z, r]) => ({ x, z, r, why }))),
  ...LAIRS.map((at) => ({ ...at, r: 5.5, why: "Something has its lair here." })),
  { x: DIGGING.x + Math.sin(DIGGING.face), z: DIGGING.z + Math.cos(DIGGING.face), r: 3.6, why: "Somebody dug here before you. Leave it as they left it." },
];

/** Why a block of the Hearthfen country may not be changed, or null. Below its footing, everything may be tunnelled. */
export function landRefusal({ height, water, plot, gate, trees = () => [] }: Site) {
  const known = new Map<number, string | null>();
  const wet = (i: number, l: number) => [[0, 0], [1, 0], [0, 1], [1, 1]].some(([a, b]) => water(i + a, l + b) > 0.1);
  return (c: Cell): string | null => {
    const wall = wallGround(c[0], c[2]);
    if (wall && !gate()) return "The wall goes down further than any pick. The Green Gate is the way through.";
    const k = cellKey(...c);
    let why = known.get(k);
    if (why === undefined) {
      const [i, j, l] = c, h = height(i + 0.5, l + 0.5);
      if (Math.hypot(i + 0.5 - HILL.x, l + 0.5 - HILL.z) < CASTLE_GROUND) why = "The castle stands on this ground.";
      else if (h - j > FOOTING + 3) {
        const at = protectedVolumeIds("over", { min: [i, h - 0.5, l], max: [i + 1, h + 1, l + 1] }, height).find((id) => WHOLE.test(id));
        why = at ? reason(at) : null;
      } else if (wall) why = "Walls stand on this ground.";
      else if (Math.hypot(i + 0.5 - VILLAGE.x, l + 0.5 - VILLAGE.z) < VILLAGE.r) why = "Hearthfen stands on this ground. Dig beyond its fence.";
      else if (plot(i + 0.5, l + 0.5, 1.5)) why = "This is your homestead. Build here from the build menu.";
      else if (wet(i, l)) why = "The water would come in.";
      else {
        const id = protectedVolumeIds("over", { min: [i, Math.min(j, h - 0.5), l], max: [i + 1, Math.max(j + 1, Math.min(h, j + 1 + FOOTING)), l + 1] }, height)[0];
        why = id ? reason(id) : h - j < STAND ? STANDS.find((s) => Math.hypot(i + 0.5 - s.x, l + 0.5 - s.z) < s.r)?.why ?? null : null;
      }
      if (known.size > 20000) known.clear();
      known.set(k, why);
    }
    // asked afresh each time: the first questions come before the trees are planted
    return why ?? (trees().some((t) => Math.hypot(c[0] + 0.5 - t.x, c[2] + 0.5 - t.z) < 0.4 * t.scale + 0.71 && height(c[0] + 0.5, c[2] + 0.5) - c[1] < STAND) ? ROOTS : null);
  };
}
