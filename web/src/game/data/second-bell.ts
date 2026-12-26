/**
 * The Second Bell, opening (Notion: "The Second Bell", Act I and "First playable narrative slice"). A village bell
 * with its rope cut rings anyway, a miner's wife clears away a second bowl, three knocks answer the first ore broken,
 * and an old digging holds a place laid for two. All of it is optional: it gates nothing, and nothing here is an
 * item, a quest or a world flag. What a character has lived is kept in its codex (`sb`).
 */
import { CREEK } from "../world/layout.ts";
export const BEATS = ["bell", "bowl", "edge", "knocks", "lunch", "lid", "home", "hand"] as const;
export type Beat = (typeof BEATS)[number];
type Lived = readonly string[] | undefined;
const has = (sb: Lived, b: Beat) => !!sb?.includes(b);

/** Hours of the day the bell sounds: before work, at noon, at supper. It reads the world's clock, so a party hears it together. */
export const TOLLS = [7.2, 12.5, 18.6] as const;
/** the second bowl is laid this many hours before a toll */
const LAID_FOR = 1.4;
/** seconds from the toll until the mine is quiet and she takes the bowl away */
export const QUIET = 9;
/** seconds a new character stands near the bell before it first sounds for them */
export const FIRST_TOLL = 16;

/** seconds after a toll before another can sound or the second bowl come out again: the first toll may fall just before a daily one */
export const HUSH = 150;

/** Whether the clock passed a toll going from one frame to the next. A jump (sleep, a corrected clock) rings nothing. */
export function tolls(from: number, to: number): boolean {
  const step = (to - from + 24) % 24;
  if (step <= 0 || step > 0.2) return false;
  return TOLLS.some((h) => (h - from + 24) % 24 > 0 && (h - from + 24) % 24 <= step);
}

/** Whether two bowls stand on the table: from a while before a toll until the mine goes quiet after it. */
export function bowlLaid(hour: number, sinceToll: number, firstPending: boolean): boolean {
  if (sinceToll < QUIET) return true;
  if (firstPending) return true;
  if (sinceToll < HUSH) return false;
  return TOLLS.some((h) => h - hour > 0 && h - hour <= LAID_FOR);
}

/** Rock that answers the first time it gives way: ore, and any seam. Loose stone, flint and wood do not. */
export const answers = (kind: string, seam: boolean) => seam || kind === "copper" || kind === "iron";

/** The old digging on the village side of the creek, west of the footbridge, and the way its mouth faces. */
export const DIGGING = { x: -14, z: 35.8, face: 2.5 } as const;
/** Where the toy wheels let his tin's lid fall: in their ruts between the digging and the footbridge, off the road. */
export const LID = { x: -5.5, z: 38.5 } as const;
/** The miner's wife stands behind the table at the west house, facing the bell. */
export const WIFE = { id: "miners_wife", x: -15.15, z: 0.11, face: 1.72 } as const;

/** The chalk hand in the nursery courtyard: its bearing on the round wall, beside the way out. */
export const NURSERY_HAND = { a: 1.26 } as const;

export const WORDS = {
  toll: "The bell rings. There is no rope on it.",
  quiet: "The mine goes quiet. She takes the second bowl off the table.",
  rope: ["The rope was cut clean, a hand's length under the bell. The rest of it is still lying in the grass.", "Nobody could ring it from here. The sound came up out of the ground."],
  knocks: "Three knocks, from under the rock.",
  bank: "Earth slips on the creek bank, west of the footbridge.",
  lunch: [
    "An old digging. Somebody sat here out of the wind and laid a place for two.",
    "Two cups. One heel of bread, gone to stone. No tin.",
    "Small wheels have marked the dirt, too narrow for a barrow. Toy wheels. They go north, uphill.",
    "Something bright is caught in the ruts, back toward the footbridge.",
  ],
  search: "You turn over the spoil in the wheel ruts.",
  keep: "What you turned over will keep. Step back into the ring.",
  found: "The lid of a lunch tin, dented, with a star scratched inside. Take it to the miner's wife.",
  home: "She knows the star. She lays the lid on his stool.",
  hand: "A child's hand, in chalk, high on the miner's door. The same small hand as the one on the nursery wall.",
  nursery: "A child's hand, in chalk, low on the nursery wall.",
} as const;

/** What the miner's wife says, by what this character has lived and whether Cookie has fallen. */
export function wifeLines(sb: Lived, cookieDown: boolean): string[] {
  const lid = ["That's his star. He scratched it so nobody would walk off with his dinner.", "So the tin is still down there with him. You brought me this much. Thank you."];
  if (has(sb, "home") && (!cookieDown || has(sb, "hand"))) return lid;
  if (cookieDown) return has(sb, "hand")
    ? ["I won't wash it off. Whoever she is, she can reach my door."]
    : ["The castle stopped, and in the morning there was a hand over my door. A child's. Look up."];
  if (has(sb, "lunch")) return ["Two cups, and no tin. Then he had it with him.", "If you find his tin, bring it home. You needn't promise anything else."];
  if (has(sb, "knocks")) return ["Three knocks. You heard it too, then.", "That's how they say there's somebody on the other side. Look by the creek, where the bank came down."];
  if (has(sb, "bowl")) return ["If you find his tin, bring it home. You needn't promise anything else."];
  return [
    "First bell calls them up. Second one means everybody's home.",
    "I lay for two. When it goes quiet down there, I put the one away.",
    "If you find his tin, bring it home. You needn't promise anything else.",
  ];
}

export type StoryEntry = { id: Beat; name: string; text: string; lead?: string };

/** The Journal's account, newest first. A lead is where to look next; it is dropped once it has been followed. */
/** What the light stands over, step by step, and the line under the objective while it does (ui/FirstLoop.tsx). */
export const LIGHT = {
  copper: "Follow the light to the copper",
  bank: "Follow the light to the slipped bank",
  ruts: "Follow the light to the wheel ruts",
  wife: "Take the lid to the miner's wife, by the light",
} as const;
export type LitStep = keyof typeof LIGHT;

/** Whether Tanic has seen the knife and given Ember, as the screen last knew it (ui/ToyLead.tsx writes it). The talk ends
 *  in Game.ts, so this is how the Journal's lead hears of it without a change there. */
export const heard = { edge: false, pick: false };

/** The copper rock nearest Hearthfen, on the creek's north bank: placed as world/overworld.ts places copper_0. */
export const COPPER = (() => {
  const [x, z] = CREEK.reduce((a, b) => (Math.abs(b[0]) < Math.abs(a[0]) ? b : a));
  return { x, z: z + 2.3 };
})();

export function storyView(sb: Lived, cookieDown: boolean): StoryEntry[] {
  const all: StoryEntry[] = [
    { id: "bell", name: "The bell with no rope", text: "Somebody cut the rope of Hearthfen's bell. It rang anyway, once, and the sound came up out of the ground." },
    { id: "bowl", name: "The second bowl", text: "The miner's wife lays supper for two. When the mine goes quiet she takes one bowl away. She asked for his tin, if it is ever found." },
    { id: "edge", name: "A sharp edge first", text: "Tanic looked at the knife, and spoke of what's knocking under the hill.", lead: has(sb, "knocks") ? undefined : "Carry a stone pick to the copper rock by the creek, and listen as it gives" },
    { id: "knocks", name: "Three knocks", text: "The rock gave way, and something underneath knocked three times.", lead: has(sb, "lunch") ? undefined : "The creek bank slipped, west of the footbridge north of Hearthfen" },
    { id: "lunch", name: "A place laid for two", text: "An old digging by the creek. Two cups, one heel of bread, no tin. Toy wheels had marked the dirt.", lead: !has(sb, "lid") ? "Something bright is caught in the wheel ruts, between the digging and the footbridge" : undefined },
    { id: "lid", name: "The lid of his tin", text: "A dented lid lay in the wheel ruts, a crooked star scratched inside it.", lead: has(sb, "home") ? undefined : "Take it to the miner's wife, at the west house" },
    { id: "home", name: "On his stool", text: "She knew the star, and laid the lid on his stool. The tin itself is still below.", lead: cookieDown ? undefined : "The wheel marks go north through the Giant Forest, up the hill" },
    { id: "hand", name: "The same small hand", text: "A child's chalk hand on the nursery wall, and the same hand on the miner's door in Hearthfen." },
  ];
  return all.filter((e) => has(sb, e.id)).reverse();
}
