import { BOSSES } from "./bosses.ts";
import type { QuestDef } from "./quests.ts";

/**
 * The road from Cookie to Bram: two linked side missions out of Hearthfen. Defeating Cookie opens the
 * first, finishing that opens the second. Neither gates the main road, and Bram's step reads the world's
 * `bram` flag rather than a payout, so a party's victory counts for everyone and a veteran who has already
 * beaten him goes straight to the hand-in.
 */

/** The chalk-marked waystones, in walking order. `face` turns the carved side to the walker; `turn` is where the hand points on that side (0 onward, + left, - right). */
export const CHALK_STONES = [
  { x: -6.4, z: 64, face: 2.47, turn: 0 },
  { x: 8.6, z: 109.4, face: -2.68, turn: 1.35 },
  { x: 27, z: 108.4, face: -0.93, turn: -1.35 },
] as const;

const stone = (i: number, text: string, sub: string) => ({ k: "reach" as const, zone: "over" as const, x: CHALK_STONES[i].x, z: CHALK_STONES[i].z, r: 5, text, sub });

export const WARDEN_CHAIN: QuestDef[] = [
  {
    id: "q_chalk_hands", shared: true, name: "The Chalk Hands", main: false, giver: "sera", requires: ["q_cookie"], level: 2,
    offer: [
      "You shut that castle up. Good. Now tell me who's been chalking hands on my waystones.",
      "Small ones. A child's. They start on the forest path and they don't point at the castle. They point away from it.",
      "Follow them. Three, that I've counted. I turned back at the third.",
    ],
    thanks: ["The old shrine. I thought so.", "Nobody chalks a road to that place unless they were told it was the way home. Sit a moment. Then ask me about Bram."],
    steps: [
      stone(0, "Find the first hand", "Chalked on a waystone on the forest path, north of the stakes"),
      stone(1, "Follow it to the fork", "Further up the forest path, where the east fork leaves it"),
      stone(2, "Find the last hand", "Along the east fork, short of the ruined shrine"),
      { k: "talk", npc: "sera", text: "Report to Sera", sub: "By Hearthfen's north stakes" },
    ],
    rewards: { xp: 90, crowns: 20, items: [["cons_draught", 1]] },
  },
  {
    id: "q_warden_oath", shared: true, name: "The Warden's Oath", main: false, giver: "sera", requires: ["q_chalk_hands"], level: 3,
    offer: [
      "Bram was a warden. A man, with a belt and a bad knee. They told him to close the forest road once the last household was through.",
      "The last household never came. So he stood in the road and held it open. The trees grew up through him and he's holding it still.",
      "He won't know you. Mind the roots. If there's any man left in there, let him put it down.",
    ],
    thanks: ["Then he can stop holding it.", "That heartwood he left will take an edge. A smith can haft a hatchet from it. I've put the iron and the wood by for you."],
    steps: [
      // the place is what puts the marker on his grove
      { k: "flag", flag: BOSSES.bram.flag, zone: BOSSES.bram.zone, x: BOSSES.bram.x, z: BOSSES.bram.z, text: "Face Bram", sub: "The ruined shrine at the end of the east fork. Step out of the root circles." },
      { k: "talk", npc: "sera", text: "Tell Sera", sub: "By Hearthfen's north stakes" },
    ],
    // with the Heartwood Bram drops, this is the rest of recipe_heartwood_axe
    rewards: { xp: 250, crowns: 90, items: [["mat_iron", 2], ["mat_wood", 2]] },
  },
];

export const WARDEN_CHAIN_IDS: readonly string[] = WARDEN_CHAIN.map((q) => q.id);
