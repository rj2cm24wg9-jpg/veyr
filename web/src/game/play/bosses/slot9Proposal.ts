import type { BossDef } from "../../data/bosses.ts";

export const SLOT9_DROP = {
  id: "key_slot9_cinder_signet", name: "Cinderbound Signet", kind: "key", stack: 1,
  damage: 0, tier: 0, slot: "none", moveset: "", heal: 0, soulbound: true,
  defence: 0, rarity: "unique", value: 0, family: "",
} as const;

export const SLOT9_PROPOSAL = {
  id: "slot9", name: "Vaskra, the Ash-Sworn Castellan (Proposal)",
  title: "The Ashen Causeway still has its sentinel.",
  zone: "waste", x: 3, z: 21, r: 11, reach: 29, hp: 1380, scale: 0.63,
  xp: 2000, crowns: 460, rewards: [[SLOT9_DROP.id, 1]], flag: "slot9", music: "boss_finlay",
} satisfies BossDef;

export const SLOT9_ARENA = "Ashen Causeway (Proposal)";
export const SLOT9_MODEL = "/models/adv_knight.glb";
export const SLOT9_PHASES = ["Embers on the Road", "Cinders in the Wake", "The Last Brazier"] as const;
export const SLOT9_ENRAGE = { text: "The Ash Oath", atHp: 0.17, after: 125, damage: 1.1, recovery: 0.88 } as const;

export const SLOT9_ATTACKS = {
  sweep: { tell: 0.90, damage: 25, guard: "parry", clip: "1H_Melee_Attack_Slice_Diagonal",
    text: "Ember sweep — guard or parry", color: 0xe6c486, shape: { kind: "lane", length: 4.6, halfWidth: 1.35 } },
  thrust: { tell: 0.83, damage: 27, guard: "block", clip: "1H_Melee_Attack_Stab",
    text: "Castellan's thrust — guard", color: 0xe8ad6a, shape: { kind: "lane", length: 5, halfWidth: 0.72 } },
  ring: { tell: 1.42, damage: 29, guard: "dodge", clip: "1H_Melee_Attack_Chop",
    text: "Cinder ring — step in, out, or dodge", color: 0xe47959, shape: { kind: "ring", inner: 1.08, outer: 2.75 } },
} as const;

export type Slot9Attack = keyof typeof SLOT9_ATTACKS;
export type Slot9Phase = 1 | 2 | 3;
export const SLOT9_PARRY = 0.22;

export function slot9Phase(hp: number, max: number): Slot9Phase {
  const fraction = max > 0 ? hp / max : 1;
  return fraction <= 0.35 ? 3 : fraction <= 0.70 ? 2 : 1;
}

export function slot9MaxHp(fighters: number) {
  const count = Number.isFinite(fighters) ? Math.max(1, Math.min(4, Math.round(fighters))) : 1;
  return Math.round(SLOT9_PROPOSAL.hp * (1 + SLOT9_PROPOSAL.scale * (count - 1)));
}

export function slot9Clip(attack: Slot9Attack, clips: ReadonlySet<string>) {
  const clip = SLOT9_ATTACKS[attack].clip;
  if (!clips.has(clip)) throw new Error(`Slot #9 proposal missing clip: ${clip}`);
  return clip;
}

export function slot9RewardNotice() {
  return `Proposed reward: ${SLOT9_DROP.name} (not awarded)`;
}

export function slot9HpBand(slot8: { hp: number; scale: number } | undefined, finlay: { hp: number; scale: number }) {
  if (!slot8) return "pending-slot8" as const;
  const hp = (def: { hp: number; scale: number }, n: number) => Math.round(def.hp * (1 + def.scale * (n - 1)));
  return [1, 2, 3, 4].every(n => hp(slot8, n) < slot9MaxHp(n) && slot9MaxHp(n) < hp(finlay, n))
    ? "in-band" as const : "outside-band" as const;
}
