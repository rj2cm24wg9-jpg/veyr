import type { WeaponHitEvent, WeaponSurface } from "../audio/weaponCombatAudio.ts";
import type { SteedGait } from "../audio/steedWaterAudio.ts";
import type { QuestStingerEvent } from "../audio/portalQuestAudio.ts";
import type { Family } from "./data/items.ts";
import { STEED_SPEED } from "./data/steed.ts";
import type { MobKind } from "./play/mobs.ts";
import type { QuestState } from "./systems/quests.ts";

type MeleeWeapon = Extract<WeaponHitEvent, { type: "swing" }>["weapon"];

export function meleeWeapon(family: Family): MeleeWeapon | undefined {
  return family === "" || family === "bow" || family === "shield" ? undefined : family;
}

export function foeMeleeWeapon(kind: MobKind, areaAttack: boolean): MeleeWeapon | undefined {
  if (areaAttack) return;
  switch (kind) {
    case "black_guard": return "sword";
    case "keep_knight":
    case "undead_knight": return "greatsword";
    case "standard_bearer": return "spear";
    case "drowned":
    case "zombie": return "fists";
  }
}

export function foeContact(kind?: MobKind): WeaponSurface {
  switch (kind) {
    case "black_guard":
    case "keep_knight":
    case "undead_knight": return "metal";
    case "skeleton": return "bone";
    default: return "flesh";
  }
}

const METAL_SHIELDS = new Set(["arm_iron_shield", "arm_steel_kite", "arm_gi_shield", "arm_home_band_shield", "arm_home_bronze_shield", "arm_home_silver_shield"]);
export function shieldContact(itemId?: string): "shield" | "metal" {
  return itemId && METAL_SHIELDS.has(itemId) ? "metal" : "shield";
}

export function ridingGait(speed: number, galloping: boolean): SteedGait | undefined {
  if (speed <= 0.15) return;
  if (speed < STEED_SPEED.trot * 0.5) return "walk";
  return galloping && speed > STEED_SPEED.trot ? "gallop" : "trot";
}

export function waterContact(before: number, after: number): "enter" | "exit" | undefined {
  const wasWet = before > 0.3, isWet = after > 0.3;
  return wasWet === isWet ? undefined : isWet ? "enter" : "exit";
}

export function questAudioTransition(questId: string, before: QuestState | undefined, after: QuestState | undefined): QuestStingerEvent | undefined {
  if (!after || before?.done) return;
  const stage = String(after.s);
  if (after.done) {
    if (questId === "q_keep" || questId === "q_wasteland") return { type: "chapter", chapterId: questId };
    return { type: "complete", questId, stage };
  }
  if (!before) return { type: "start", questId };
  if (after.s > before.s) return { type: "objective", questId, stage };
}
