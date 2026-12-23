import { BEASTS } from "../../data/codex.ts";
import { BOSSES } from "../../data/bosses.ts";
import { QUEST_BY_ID, QUESTS, type QuestDef } from "../../data/quests.ts";
import { registerBoss } from "../bossapi.ts";
import { SHIFT_BELOW } from "./shift-below.ts";

/**
 * Everything that makes the Shift Below part of the game, in one call. NOTHING in the shipping game calls it yet:
 * a boss with no realm row could be woken and never hurt, and a bestiary page nobody can fill would close the
 * Naturalist deed. The local proof build calls it (scripts/shift-below/vite.proof.config.mjs).
 *
 * To release, once the realm rows are approved: move the three entries into data/bosses.ts, data/codex.ts and
 * data/quests.ts, register the factory in bosses/index.ts, and run `npm run seed`.
 */

export const SHIFT_BEAST = {
  name: "The Shift Below", where: "Lanternvein Mine",
  lore: "Four cages, one drum, and nobody at the crank. Step out of the red, strike the axle while it is jammed, and turn a hand crank when it brings a friend.", boss: true,
};

export const SHIFT_QUEST: QuestDef = {
  id: "q_shift_below", name: "One Cage Too Many", main: false, giver: "holt", requires: ["q_gate"], level: 5,
  offer: [
    "The lift at Lanternvein came up with nineteen lunch tins on it. The board lists eighteen men.",
    "It went back down on its own. The cable has been moving at night since, with nobody at the crank.",
    "It wears a warden's seal: Bram's. While he stands, nobody opens it. After that, hang the lost tags back on the rack and pull the lift twice. The first time it comes up empty.",
  ],
  thanks: [
    "So that's who had the nineteenth tin. He used to bring the last man out.",
    "There's a tooth mark in it, and a toll number on the lid. Voss will know the number.",
    "We're sending bread down on that lift now. It ought to carry something kinder than ore.",
  ],
  steps: [
    { k: "flag", flag: "bram", text: "Break the warden's seal", sub: "Bram, Warden of the Giant Forest" },
    { k: "reach", zone: "mine", text: "Go down the Lanternvein Mine", sub: "Three lost tags and a spare shift pin lie on the way down" },
    { k: "boss", boss: "shift_below", text: "Stop the shift below", sub: "The Deep Gallery. Hang the tags, then pull the lift twice." },
    { k: "talk", npc: "holt", text: "Tell Holt who had the nineteenth tin", sub: "The forge in Harrenvale" },
  ],
  rewards: { xp: 300, crowns: 80, items: [] },
};

export function registerShiftBelow() {
  BOSSES[SHIFT_BELOW.id] = SHIFT_BELOW;
  BEASTS["boss_" + SHIFT_BELOW.id] = SHIFT_BEAST;
  if (!QUESTS.some((q) => q.id === SHIFT_QUEST.id)) QUESTS.push(SHIFT_QUEST);
  QUEST_BY_ID[SHIFT_QUEST.id] = SHIFT_QUEST;
  registerBoss(SHIFT_BELOW.id, () => import("./shift-below.ts").then((m) => m.loadShiftBelow()));
}
