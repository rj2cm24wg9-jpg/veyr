import type { HumanAction } from "../engine/rig.ts";
import { NODE_DEFS, nodeTool } from "../data/world.ts";
import { STATIONS, ZONES, type ZoneId } from "../data/zones.ts";
import { hitWindow } from "../engine/anim/markers.ts";
import { minesRock } from "./peerblow.ts";

// What another player is working at, from what their client already sends. Every job is sent as the action "gather"; its length
// says which one it is (Game.ts gather, promptAct and beginRevive). Crafting is not sent yet: see `wk` in remote.ts.

export type Work = "mine" | "chop" | "forage" | "tend" | "smith" | "build" | "stir" | "read" | "make";

/** Seconds a stroke of the axe takes, by the best axe carried (rules.ts chopSeconds), and the axe that is drawn for it. */
const CHOPS: readonly (readonly [number, string])[] = [[1.2, "wpn_stone_hatchet"], [0.9, "wpn_iron_axe"], [0.68, "wpn_graveiron_axe"]];
/** Seconds a hand-gather takes at most: a well-trodden forager is quicker. */
const FORAGE = 0.62;
/** Tick numbers are rounded to 0.01. */
const NEAR = 0.006;
const REACH = 2.6;
const PICK = "wpn_stone_pick";

/** The rock whose place is in the data; the Hearthfen's own nodes are placed by its builder, so they are not known here. */
const ROCKS = NODE_DEFS.filter((d) => d.x !== undefined && d.z !== undefined && d.tier >= 2 && nodeTool(d) === "pick" && !["wheat", "marigold", "rotcap", "widowsveil", "fibre"].includes(d.kind))
  .map((d) => ({ zone: d.zone, x: ZONES[d.zone].ox + d.x!, z: d.z! }));

export type Job = {
  work: Work;
  /** the item drawn in the hand; null for bare hands, undefined for whatever is already held */
  tool: string | null | undefined;
};

type Held = { moveset: string; family: string } | undefined;

/** The job behind a gather, or null for any other action. */
export function jobOf(a: HumanAction, dur: number, held: Held, zone: ZoneId, x: number, z: number): Job | null {
  if (a !== "gather") return null;
  if (minesRock(a, dur, held?.moveset)) return { work: "mine", tool: undefined };
  const chop = CHOPS.find(([s]) => Math.abs(dur - s) < NEAR);
  if (chop) return { work: "chop", tool: held?.family === "axe" ? undefined : chop[1] };
  if (dur > FORAGE + NEAR) return { work: "tend", tool: null }; // dressing a carcass, pulling a friend up
  const pick = !!held?.moveset.includes("pick");
  if (pick || ROCKS.some((r) => r.zone === zone && Math.hypot(r.x - x, r.z - z) < REACH)) return { work: "mine", tool: pick ? undefined : PICK };
  return { work: "forage", tool: null };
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
  mine: "heavy", chop: "heavy", forage: "gather", tend: "gather", smith: "hammer", build: "hammer", stir: "sweep", read: "talk", make: "gather",
};

/** Jobs done down on one knee. */
export const kneels = (w: Work) => w === "forage" || w === "tend" || w === "make";

/** The fraction of a gather at which the tool bites, as in Game.ts. */
export const workPeak = (w: Work) => hitWindow(w === "tend" ? "gather.revive" : "gather.mine").at;
