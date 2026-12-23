/**
 * What the crafting list says about each recipe at a glance: can it be made now, and is the result already carried.
 * It only words what the HUD already decided (`ok`, `can`, `locked`, `limit`), so it can never disagree with the Craft button.
 */
import { countLabel } from "./countLabel.ts";
import { craftableTimes } from "./craftCategory.ts";

type Recipe = { ok: boolean; can: boolean; locked: boolean; limit?: number; inputs: readonly { n: number; have: number }[] };
export type CraftStateKind = "ready" | "station" | "missing" | "locked" | "full";
export type CraftState = { kind: CraftStateKind; text: string };

/** The most that can be made in one go: what the materials allow, inside the healing-item limit. */
export function craftMax(c: Pick<Recipe, "inputs" | "limit">): number {
  return Math.min(craftableTimes(c.inputs), c.limit ?? Infinity);
}

export function craftState(c: Recipe): CraftState {
  if (c.ok) {
    const times = craftMax(c);
    return { kind: "ready", text: times > 1 ? `Craftable now ×${times}` : "Craftable now" };
  }
  if (c.locked) return { kind: "locked", text: "Locked" };
  const short = c.inputs.filter((i) => i.have < i.n).length;
  if (short) return { kind: "missing", text: `Missing ${countLabel(short, "material")}` };
  if (c.limit === 0) return { kind: "full", text: "Healing items full" };
  return { kind: "station", text: "Materials ready" };
}

export type Carried = { count: number; worn: number };
const NONE: Carried = { count: 0, worn: 0 };

/** How many of each item are on the player, stacks added up, and how many of those are equipped. */
export function carriedCounts(items: readonly { id: string; count: number; equipped: boolean }[]): (id: string) => Carried {
  const held = new Map<string, Carried>();
  for (const i of items) {
    const h = held.get(i.id) ?? NONE;
    held.set(i.id, { count: h.count + i.count, worn: h.worn + (i.equipped ? i.count : 0) });
  }
  return (id) => held.get(id) ?? NONE;
}

/** "Carrying 3", "Equipped", "Carrying 2, 1 equipped"; "None carried" when there are none. */
export function carriedText({ count, worn }: Carried): string {
  if (count === 0) return "None carried";
  if (worn === 0) return `Carrying ${count}`;
  return worn === count && count === 1 ? "Equipped" : `Carrying ${count}, ${worn} equipped`;
}
