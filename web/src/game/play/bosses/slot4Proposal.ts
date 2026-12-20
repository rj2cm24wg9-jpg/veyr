import type { BossDef } from "../../data/bosses.ts";

export const SLOT4_DROP = {
  id: "key_slot4_peat_seal", name: "Peatkeeper's Seal", kind: "key", stack: 1,
  damage: 0, tier: 0, slot: "none", moveset: "", heal: 0, soulbound: true,
  defence: 0, rarity: "unique", value: 0, family: "",
} as const;

export const SLOT4_PROPOSAL = {
  id: "slot4", name: "Odrin, the Mire Warden (Proposal)",
  title: "The old causeway's keeper collects a toll in peat and iron.",
  zone: "mire", x: -2, z: 38, r: 12, reach: 28, hp: 690, scale: 0.6,
  xp: 850, crowns: 185, rewards: [[SLOT4_DROP.id, 1]], flag: "slot4", music: "boss_boe",
} satisfies BossDef;

export const SLOT4_MODEL = "/models/adv_barbarian.glb";
export const SLOT4_PHASES = ["", "The Toll", "Sinking Stones", "The Mire Rises"];
export const SLOT4_ENRAGE = "Last Toll";
export const SLOT4_IDLE = "Idle";
export const SLOT4_ATTACKS = {
  sweep: { text: "Gate sweep — guard or parry", tell: 1, damage: 21, reach: 4.6, width: 1.5, defense: "parry", clip: "1H_Melee_Attack_Slice_Diagonal", color: 0xe1bf81 },
  thrust: { text: "Toll thrust — guard", tell: 0.88, damage: 20, reach: 5.2, width: 0.85, defense: "block", clip: "1H_Melee_Attack_Stab", color: 0xebad69 },
  pool: { text: "Peat pool — move or dodge", tell: 1.35, damage: 22, radius: 2.55, defense: "dodge", clip: "1H_Melee_Attack_Chop", color: 0xe77e60 },
} as const;
export type Slot4Attack = keyof typeof SLOT4_ATTACKS;

export const SLOT4_PARRY_WINDOW = 0.22;
export const SLOT4_ENRAGE_TIME = 105;

export function slot4Orders(hp: number, max: number, elapsed: number, fighters: number) {
  const party = Number.isFinite(fighters) ? Math.max(1, Math.min(4, Math.round(fighters))) : 1;
  const ratio = max > 0 ? hp / max : 1;
  const phase = ratio <= 0.32 ? 3 : ratio <= 0.68 ? 2 : 1;
  const enraged = hp > 0 && (ratio <= 0.16 || elapsed >= SLOT4_ENRAGE_TIME);
  const rest = phase === 3 ? 0.78 : phase === 2 ? 0.95 : 1.12;
  return { phase, enraged, rest: rest * (enraged ? 0.84 : 1), damage: enraged ? 1.1 : 1,
    maxHp: Math.round(SLOT4_PROPOSAL.hp * (1 + SLOT4_PROPOSAL.scale * (party - 1))) };
}

export function slot4AttackAt(phase: number, index: number): Slot4Attack {
  const pattern = phase >= 3 ? ["pool", "thrust", "pool", "sweep"] as const
    : phase === 2 ? ["pool", "sweep", "thrust"] as const : ["sweep"] as const;
  return pattern[index % pattern.length];
}

export function slot4LaneHits(attack: "sweep" | "thrust", dx: number, dz: number, yaw: number) {
  const { reach, width } = SLOT4_ATTACKS[attack];
  const sx = Math.sin(yaw), sz = Math.cos(yaw);
  const forward = dx * sx + dz * sz;
  return forward >= 0 && forward <= reach && Math.abs(dx * sz - dz * sx) <= width;
}

export function slot4PoolHits(dx: number, dz: number) {
  return Math.hypot(dx, dz) <= SLOT4_ATTACKS.pool.radius;
}

export function slot4Defense(attack: Slot4Attack, iframe: boolean, facingGuard: boolean, guardAge: number, bonus = 0) {
  if (iframe) return "dodge";
  const defense = SLOT4_ATTACKS[attack].defense;
  if (!facingGuard || defense === "dodge") return "hit";
  return defense === "parry" && guardAge < SLOT4_PARRY_WINDOW + bonus ? "parry" : "block";
}

export function slot4Clip(attack: Slot4Attack, clips: ReadonlySet<string> | ReadonlyMap<string, unknown>) {
  const clip = SLOT4_ATTACKS[attack].clip;
  if (!clips.has(clip)) throw new Error(`Slot 4 preview is missing its ${attack} clip: ${clip}`);
  return clip;
}

export function slot4VictoryNotice() {
  return `Proposed reward: ${SLOT4_DROP.name} (preview only; nothing awarded)`;
}
