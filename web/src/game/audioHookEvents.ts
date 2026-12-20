import type { CombatAudioEvent } from "../audio/combat.ts";
import type { At } from "../audio/audio02/engineBridge.ts";

export const LOW_HEALTH = 0.35;
const RECOVERED_HEALTH = 0.40;

export function lowHealthCue(wasLow: boolean, ratio: number): boolean {
  return ratio > 0 && ratio < (wasLow ? RECOVERED_HEALTH : LOW_HEALTH);
}

export function meleeImpact(target: string | undefined, at: At): CombatAudioEvent | undefined {
  const material = target === "finlay" || target === "warlord" || target === "arm_steel_chest" || target === "arm_bk_chest"
    ? "plate" : target === "arm_iron_chest" ? "mail" : undefined;
  return material && { type: "armour-impact", material, at };
}

export function isPortalArch(id: string): boolean {
  return id === "over_burger" || id === "burger_over";
}
