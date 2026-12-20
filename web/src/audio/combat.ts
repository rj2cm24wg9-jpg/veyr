import type { At } from "./audio02/engineBridge.ts";

export type CombatAudioEvent =
  | { type: "bow-release" | "bow-impact"; at: At }
  | { type: "armour-impact"; material: "plate" | "mail"; at: At }
  | { type: "low-health" };

export const COMBAT_SFX = {
  combat_swing: 1,
  combat_light_hit: 1,
  combat_heavy_hit: 1,
  combat_block: 1,
  combat_parry: 1,
  combat_dodge: 1,
  combat_crit: 1,
  combat_hurt: 1,
  combat_death: 1,
  combat_growl: 1,
  combat_yelp: 1,
  combat_shriek: 1,
  combat_ember: 1,
  combat_burn: 1,
  combat_charge: 1,
  combat_beam: 1,
  combat_bow_release: 1,
  combat_bow_impact: 1,
  combat_armour_impact: 1,
  combat_low_health: 1,
} as const;

export type CombatSfxId = keyof typeof COMBAT_SFX;
