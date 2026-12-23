import { BOSSES } from "../data/bosses.ts";
import { BOSS_NEWS, TROPHY_REMARKS } from "../data/npc-reactions.ts";
import type { QuestBook, QuestCtx } from "./quests.ts";
import { OATH_QUEST, type TrailView } from "./wardenTrail.ts";

/**
 * What is left to do once the Warden's Oath is handed in: Sera has a last word, and the grove is worth a second
 * visit. It is a walk, not a quest: it grants nothing, asks the realm for nothing, and every word in it was
 * already in the game. How far a character has walked is kept on this device only, so losing it costs nobody
 * anything: they hear Sera once more.
 */

/** 0: Sera has not had her last word. 1: the grove has not been seen again. 2: over, for good. */
export type EpilogueStage = 0 | 1 | 2;
export const BRAM_MAUL = "wpn_bram_maul";
/** how near his shrine counts as having come back to the grove: inside the last lanterns */
export const GROVE_BACK = 14;

export const readStage = (raw: string | null): EpilogueStage => (raw === "1" ? 1 : raw === "2" ? 2 : 0);

/** The oath is handed in and Bram is down in this world: until both, there is nothing to look back on. */
export const epilogueOpen = (book: QuestBook, ctx: QuestCtx) => !!book[OATH_QUEST]?.done && ctx.worldFlag(BOSSES.bram.flag);

export function epilogueMarker(book: QuestBook, ctx: QuestCtx, stage: EpilogueStage): TrailView["marker"] {
  if (stage === 2 || !epilogueOpen(book, ctx)) return null;
  return stage === 0 ? { npc: "sera" } : { zone: BOSSES.bram.zone, x: BOSSES.bram.x, z: BOSSES.bram.z, over: "grove" };
}

/** Sera's last word, or null when she has none: her own news of Bram, and what is said of his maul if it is in hand. */
export function closingLines(npc: string, held: string, book: QuestBook, ctx: QuestCtx, stage: EpilogueStage): string[] | null {
  if (npc !== "sera" || stage !== 0 || !epilogueOpen(book, ctx)) return null;
  return [BOSS_NEWS.sera.bram!, ...(held === BRAM_MAUL ? [TROPHY_REMARKS[BRAM_MAUL][0]] : [])];
}

export const backAtGrove = (book: QuestBook, ctx: QuestCtx, stage: EpilogueStage) =>
  stage === 1 && epilogueOpen(book, ctx) && ctx.zone === BOSSES.bram.zone && Math.hypot(ctx.x - BOSSES.bram.x, ctx.z - BOSSES.bram.z) < GROVE_BACK;
