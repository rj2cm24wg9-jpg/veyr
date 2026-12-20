import type { At } from "./audio02/engineBridge.ts";
import type { Family } from "../game/data/items.ts";

export const WEAPON_COMBAT_SFX = {
  wc_sw_blade: 2, wc_sw_weight: 2, wc_sw_quick: 2,
  wc_hit_blade: 2, wc_hit_axe: 2, wc_hit_thrust: 2, wc_hit_blunt: 2, wc_hit_fist: 2,
  wc_hit_wood: 2, wc_hit_metal: 2, wc_hit_bone: 2,
} as const;
export type WeaponCombatSfx = keyof typeof WEAPON_COMBAT_SFX;
type MeleeFamily = Exclude<Family, "" | "bow" | "shield">;
export type WeaponSurface = "flesh" | "wood" | "shield" | "metal" | "bone";
type Context = { at?: At; heavy?: boolean };
export type WeaponHitEvent = Context & (
  | { weapon: MeleeFamily; type: "swing" }
  | { weapon: MeleeFamily; type: "hit" | "crit"; surface?: WeaponSurface }
  | { weapon: MeleeFamily | "shield"; type: "block"; surface?: Exclude<WeaponSurface, "flesh"> }
);

const FAMILY = {
  sword:      { swing: "wc_sw_blade",  hit: "wc_hit_blade",  rate: 1.00, gain: 1.00 },
  greatsword: { swing: "wc_sw_weight", hit: "wc_hit_blade",  rate: 0.83, gain: 1.10 },
  axe:        { swing: "wc_sw_weight", hit: "wc_hit_axe",    rate: 0.89, gain: 1.08 },
  mace:       { swing: "wc_sw_weight", hit: "wc_hit_blunt",  rate: 0.86, gain: 1.12 },
  dagger:     { swing: "wc_sw_quick",  hit: "wc_hit_thrust", rate: 1.21, gain: 0.88 },
  spear:      { swing: "wc_sw_quick",  hit: "wc_hit_thrust", rate: 1.03, gain: 0.98 },
  staff:      { swing: "wc_sw_blade",  hit: "wc_hit_blunt",  rate: 1.12, gain: 0.93 },
  fists:      { swing: "wc_sw_quick",  hit: "wc_hit_fist",   rate: 1.13, gain: 0.85 },
  pick:       { swing: "wc_sw_weight", hit: "wc_hit_thrust", rate: 0.96, gain: 1.00 },
  shield:     { gain: 1, rate: 0.95 },
} as const satisfies Record<MeleeFamily | "shield", { gain: number; rate: number; swing?: WeaponCombatSfx; hit?: WeaponCombatSfx }>;

const CONTACT = {
  wood: "wc_hit_wood",
  shield: "wc_hit_wood",
  metal: "wc_hit_metal",
  bone: "wc_hit_bone",
} as const;

export function weaponCue(event: WeaponHitEvent): { id: WeaponCombatSfx; gain: number; rate: number } {
  const family = FAMILY[event.weapon];
  const id = event.type === "swing" ? FAMILY[event.weapon].swing
    : event.type === "block" ? CONTACT[event.surface ?? (event.weapon === "shield" ? "shield" : "metal")]
    : event.surface && event.surface !== "flesh" ? CONTACT[event.surface] : FAMILY[event.weapon].hit;
  const gain = event.type === "swing" ? 0.45 : event.type === "crit" ? 0.75 : event.type === "block" ? 0.61 : 0.59;
  return { id, gain: gain * family.gain * (event.heavy ? 1.12 : 1),
    rate: family.rate * (event.heavy ? 0.91 : 1) * (event.type === "crit" ? 1.06 : 1) };
}
