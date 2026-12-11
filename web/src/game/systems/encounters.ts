/**
 * Living-world encounters: the pure rules. When an encounter shows up (time of day,
 * a 1-in-N day roll, whether it is already met), what its prompt says, and the two
 * choices that are settled by what the player carries — the toll (pay if you can,
 * fight if you cannot) and the traveller (a bandage in hand, or only sympathy).
 * No rendering, no state: the game passes a small ctx and applies the outcome.
 */
import { ENCOUNTERS, type EncounterDef } from "../data/encounters.ts";

/** Night in Veyrmarch: the same hours the world's own night check uses. */
export const isNightHour = (hour: number) => hour >= 20.5 || hour < 5.5;

/** Deterministic day roll (FNV-1a, like the bounty board): the same encounter on the same day for everyone. */
export function dayRoll(day: string, id: string): number {
  let h = 2166136261;
  for (const ch of `${day}:${id}`) h = Math.imul(h ^ ch.charCodeAt(0), 16777619) >>> 0;
  return h;
}

/** What the game can see when judging an encounter. */
export type EncounterCtx = {
  hour: number;
  /** "YYYY-MM-DD", for the pedlar's 1-in-N day roll */
  day: string;
  crowns: number;
  count: (item: string) => number;
  done: (id: string) => boolean;
};

export function encounterVisible(def: EncounterDef, ctx: EncounterCtx): boolean {
  if (ctx.done(def.id)) return false;
  if (def.when === "night" && !isNightHour(ctx.hour)) return false;
  if (def.when === "day" && isNightHour(ctx.hour)) return false;
  if (def.chanceDays && dayRoll(ctx.day, def.id) % def.chanceDays !== 0) return false;
  return true;
}

/** The interact prompt, or null when there is nothing to meet right now. */
export function encounterLabel(def: EncounterDef, ctx: EncounterCtx): string | null {
  return encounterVisible(def, ctx) ? def.label : null;
}

/** The toll: pay the crowns if you carry them, fight the keepers if you cannot. */
export function tollOutcome(crowns: number, toll: number): "pay" | "fight" {
  return crowns >= toll ? "pay" : "fight";
}

/** The traveller: a bandage in hand, or only sympathy. */
export function travellerOutcome(hasBandage: boolean): "give" | "ask" {
  return hasBandage ? "give" : "ask";
}

/** Encounters still to meet, in the order they are defined. */
export function unmetEncounters(ctx: EncounterCtx): EncounterDef[] {
  return ENCOUNTERS.filter((e) => encounterVisible(e, ctx));
}
