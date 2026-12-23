import type { HumanAction } from "../engine/rig.ts";
import { NODE_DEFS, nodeTool } from "../data/world.ts";
import { STATIONS, ZONES, type ZoneId } from "../data/zones.ts";
import { CREEK, IRON } from "../world/layout.ts";
import { ITEMS } from "../data/items.ts";
import { hitWindow } from "../engine/anim/markers.ts";
import { minesRock } from "./peerblow.ts";

// What another player is working at, from what their client already sends. Every job is sent as the action "gather"; its length
// says which one it is (Game.ts gather, promptAct and beginRevive). Crafting is not sent yet: see `wk` in remote.ts.

export type Work = "mine" | "chop" | "forage" | "glean" | "dress" | "revive" | "smith" | "build" | "stir" | "read" | "make";

/** Seconds a stroke of the axe takes, by the best axe carried (rules.ts chopSeconds), and the axe that is drawn for it. */
const CHOPS: readonly (readonly [number, string])[] = [[1.2, "wpn_stone_hatchet"], [0.9, "wpn_iron_axe"], [0.68, "wpn_graveiron_axe"]];
/** Seconds a hand-gather takes at most: a well-trodden forager is quicker. */
const FORAGE = 0.62;
/** Tick numbers are rounded to 0.01. */
const NEAR = 0.006;
const REACH = 3.2;
/** A worker's client turns them to what they work at, so a rock further than this off their nose is not the one. */
const FACING = 0.3;
/** Dressing a carcass and, without the realm's own revive, pulling a friend up both take this long; the realm's takes over 3 s. */
const SHORT_REVIVE = 1.1;
const KNIFE = "wpn_stone_knife";

/** The least pick that bites rock of each tier. */
const PICKS = Object.values(ITEMS).filter((i) => i.moveset.includes("pick")).sort((a, b) => a.tier - b.tier);
const pickOf = (tier: number) => (PICKS.find((p) => p.tier >= tier) ?? PICKS[PICKS.length - 1]).id;

const beside = (x: number, off: number): readonly [number, number] => {
  const [cx, cz] = CREEK.reduce((best, c) => (Math.abs(c[0] - x) < Math.abs(best[0] - x) ? c : best));
  return [cx, cz + off];
};
/** The Hearthfen's own rock stands where world/overworld.ts puts it, not in the data (peerwork.test.ts holds the two together). */
const FEN_ROCKS: Record<string, readonly (readonly [number, number])[]> = {
  flint: [beside(-6, -3.2), beside(13, 3.4), beside(-24, -3.4), beside(30, -3.2)],
  stone: [[15, 55], [-25, 75], [35, 121]],
  copper: [beside(0, 2.3), beside(-31, 2.8), beside(22, -2.9), beside(46, 3)],
  iron: [[IRON.x, IRON.z], [IRON.x - 3, IRON.z + 30]],
};
const PLANTS = ["wheat", "marigold", "rotcap", "widowsveil", "fibre"];
type Rock = { id: string; zone: ZoneId; tier: number; x: number; z: number };
export const ROCKS: readonly Rock[] = NODE_DEFS.filter((d) => nodeTool(d) === "pick" && !PLANTS.includes(d.kind)).flatMap((d) => {
  const at = d.x !== undefined && d.z !== undefined ? [d.x, d.z] : d.zone === "over" ? FEN_ROCKS[d.kind]?.[Number(d.id.split("_")[1])] : undefined;
  return at ? [{ id: d.id, zone: d.zone, tier: d.tier, x: ZONES[d.zone].ox + at[0], z: at[1] }] : [];
});

/** The rock someone at (x, z) turned to `yaw` is working at. */
function rockAt(zone: ZoneId, x: number, z: number, yaw: number): Rock | undefined {
  return ROCKS.find((r) => {
    const off = Math.atan2(r.x - x, r.z - z) - yaw;
    return r.zone === zone && Math.hypot(r.x - x, r.z - z) < REACH && Math.abs(Math.atan2(Math.sin(off), Math.cos(off))) < FACING;
  });
}

/** Where a worker stands and faces, and how far off the nearest carcass and the nearest fallen player lie. */
export type Spot = { zone: ZoneId; x: number; z: number; yaw: number; carcass: number; fallen: number };

export type Job = {
  work: Work;
  /** the item drawn in the hand; null for bare hands, undefined for whatever is already held */
  tool: string | null | undefined;
};

type Held = { moveset: string; family: string } | undefined;

/** The job behind a gather, or null for any other action. */
export function jobOf(a: HumanAction, dur: number, held: Held, at: Spot): Job | null {
  if (a !== "gather") return null;
  if (minesRock(a, dur, held?.moveset)) return { work: "mine", tool: undefined };
  const chop = CHOPS.find(([s]) => Math.abs(dur - s) < NEAR);
  if (chop) return { work: "chop", tool: held?.family === "axe" ? undefined : chop[1] };
  if (dur > FORAGE + NEAR) {
    // the game offers whichever lies nearer; a knife is only ever drawn over a carcass that is there
    if (dur > SHORT_REVIVE + NEAR || at.carcass > REACH || at.fallen < at.carcass) return { work: "revive", tool: null };
    return { work: "dress", tool: held?.family === "dagger" ? undefined : KNIFE };
  }
  const rock = rockAt(at.zone, at.x, at.z, at.yaw);
  if (held?.moveset.includes("pick")) return { work: "mine", tool: undefined };
  if (!rock) return { work: "forage", tool: null };
  return rock.tier < 2 ? { work: "glean", tool: null } : { work: "mine", tool: pickOf(rock.tier) };
}

const SMITH: Job = { work: "smith", tool: "hammer" };
const BUILD: Job = { work: "build", tool: "hammer" };
const STIR: Job = { work: "stir", tool: "ladle" };
const READ: Job = { work: "read", tool: null };
const MAKE: Job = { work: "make", tool: null };

/** The job at a crafting station. An unknown station (a newer client's) is making something by hand. */
export function stationJob(station: string): Job {
  switch (station) {
    case "bench": return BUILD;
    case "forge": case "blacksmith": case "armourer": return SMITH;
    case "cook": case "alchemist": return STIR;
    case "enchanter": return READ;
    default: return MAKE;
  }
}

/** Which way to face the station being worked at, or null when none of that kind is in reach. */
export function stationYaw(station: string, zone: ZoneId, x: number, z: number): number | null {
  for (const s of STATIONS) {
    const dx = ZONES[s.zone].ox + s.x - x;
    const dz = s.z - z;
    if (s.zone === zone && s.kind === station && Math.hypot(dx, dz) < s.r + 0.5) return Math.atan2(dx, dz);
  }
  return null;
}

/** The pose that shows the job. */
export const workPose: Record<Work, HumanAction> = {
  mine: "heavy", chop: "heavy", forage: "gather", glean: "gather", dress: "gather", revive: "gather", smith: "hammer", build: "hammer", stir: "sweep", read: "talk", make: "gather",
};

/** Jobs done down on one knee. */
export const kneels = (w: Work) => w === "forage" || w === "glean" || w === "dress" || w === "revive" || w === "make";

/** The fraction of a gather at which the tool bites, as in Game.ts. */
export const workPeak = (w: Work) => hitWindow(w === "dress" || w === "revive" ? "gather.revive" : "gather.mine").at;
