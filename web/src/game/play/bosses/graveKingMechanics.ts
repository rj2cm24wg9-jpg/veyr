import { BOSSES, bossHp } from "../../data/bosses.ts";

export const GRAVE_KING_BODY = "/models/skeleton_warrior.glb";
export const GRAVE_KING_PHASES = [
  { name: "The king", entersAt: 1, chase: 2.1, recovery: 2.1, line: "Kneel. Everyone does, in the end." },
  { name: "Crown cracked", entersAt: 0.62, chase: 2.35, recovery: 1.85, line: "My court, rise from the dust." },
  { name: "The last court", entersAt: 0.28, chase: 2.55, recovery: 1.65, line: "The last bell. Leave the marked ground." },
] as const;
export const GRAVE_KING_ENRAGE = { time: 150, hp: 0.13, damage: 1.13, cadence: 0.87, warning: 2.2, line: "The Last Oath! Keep clear until the bell fades." } as const;
export const GRAVE_KING_HAZARD = { radius: 2.05, warning: 2.2, damage: 8, color: 0xe9b279 } as const;

export const GRAVE_KING_ATTACKS = {
  cleave: { clip: "1H_Melee_Attack_Slice_Diagonal", tell: 1.18, reach: 3.05, half: 0.93, damage: 6, parry: 0.36, block: true, dodge: true, color: 0xffc77b },
  thrust: { clip: "1H_Melee_Attack_Stab", tell: 1.25, reach: 3.75, half: 0.48, damage: 8, parry: 0.36, block: true, dodge: true, color: 0xffc77b },
  chop: { clip: "2H_Melee_Attack_Chop", tell: 1.48, reach: 3.45, half: 0.64, damage: 10, parry: 0, block: false, dodge: true, color: 0xff684b },
} as const;
export type GraveAttack = keyof typeof GRAVE_KING_ATTACKS;
export type GravePhase = 1 | 2 | 3;

function fraction(hp: number, max: number) {
  return max > 0 && Number.isFinite(max) && Number.isFinite(hp) ? Math.min(1, Math.max(0, hp / max)) : 1;
}

export function gravePhase(hp: number, max: number): GravePhase {
  const f = fraction(hp, max);
  return f <= GRAVE_KING_PHASES[2].entersAt ? 3 : f <= GRAVE_KING_PHASES[1].entersAt ? 2 : 1;
}

export function graveEnrages(hp: number, max: number, elapsed: number): boolean {
  return hp > 0 && (elapsed >= GRAVE_KING_ENRAGE.time || fraction(hp, max) <= GRAVE_KING_ENRAGE.hp);
}

export function graveRecovery(phase: GravePhase, enraged: boolean): number {
  return GRAVE_KING_PHASES[phase - 1].recovery * (enraged ? GRAVE_KING_ENRAGE.cadence : 1);
}

export function graveDamage(base: number, enraged: boolean): number {
  return Math.round(base * (enraged ? GRAVE_KING_ENRAGE.damage : 1));
}

export function graveParty(size: number) {
  const n = Number.isFinite(size) ? Math.max(1, Math.min(4, Math.round(size))) : 1;
  return { size: n, legacyHp: bossHp(BOSSES.grave_king, n), adds: n >= 3 ? 2 : 1 };
}

export function graveAttackFor(phase: GravePhase, sequence: number): GraveAttack {
  return phase === 1 ? "cleave" : sequence % 2 === 0 ? (phase === 2 ? "thrust" : "chop") : "cleave";
}

export function graveAttackClip(attack: GraveAttack, clips: { has(name: string): boolean }): string | null {
  const clip = GRAVE_KING_ATTACKS[attack].clip;
  return clips.has(clip) ? clip : null;
}

export function graveDefence(attack: GraveAttack, blockAge: number, rolling: boolean, guarding: boolean): "dodge" | "block" | "parry" | "hit" {
  const rule = GRAVE_KING_ATTACKS[attack];
  if (rolling && rule.dodge) return "dodge";
  if (!guarding || !rule.block) return "hit";
  return blockAge >= 0 && blockAge < rule.parry ? "parry" : "block";
}

export function graveParryBonus(source?: string): number {
  return source === BOSSES.grave_king.id ? GRAVE_KING_ATTACKS.cleave.parry - 0.22 : 0;
}

export function graveUniqueDrops() {
  return BOSSES.grave_king.rewards.filter(([id]) => id === "wpn_grave_blade" || id === "wpn_soulbreaker_pick");
}
