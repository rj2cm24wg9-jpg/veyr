import {
  SLOT9_ATTACKS, SLOT9_ENRAGE, SLOT9_PARRY, SLOT9_PHASES, slot9Phase, slot9RewardNotice,
  type Slot9Attack, type Slot9Phase,
} from "./slot9Proposal.ts";

type Point = { x: number; z: number };
type Guard = { iframe: boolean; facing: boolean; holding: boolean; age: number };
const PATTERNS = [
  ["sweep", "thrust"],
  ["ring", "sweep", "thrust"],
  ["ring", "thrust", "ring", "sweep"],
] as const;
const RECOVERY = [1.04, 0.94, 0.84] as const;

export type Slot9Tell = {
  attack: Slot9Attack; origin: Point; yaw: number; duration: number; recovery: number; damage: number;
  phase: Slot9Phase; enraged: boolean; text: string; callouts: string[]; color: number;
};

export function planSlot9Tell(
  hp: number, max: number, elapsed: number, previous: Slot9Tell | null, step: number,
  caster: Point, target: Point,
): Slot9Tell | null {
  if (!Number.isFinite(hp) || !Number.isFinite(max) || max <= 0 || hp <= 0) return null;
  const phase = slot9Phase(hp, max);
  const pattern = PATTERNS[phase - 1];
  const index = !Number.isFinite(step) || previous && previous.phase !== phase ? 0 : Math.max(0, Math.floor(step)) % pattern.length;
  const attack = pattern[index];
  const a = SLOT9_ATTACKS[attack];
  const enraged = !!previous?.enraged || hp / max <= SLOT9_ENRAGE.atHp || elapsed >= SLOT9_ENRAGE.after;
  const callouts: string[] = [];
  if (previous?.phase !== phase) callouts.push(SLOT9_PHASES[phase - 1]);
  if (!previous?.enraged && enraged) callouts.push(SLOT9_ENRAGE.text);
  return { attack, phase, enraged, callouts, text: a.text, color: a.color,
    duration: a.tell, damage: Math.round(a.damage * (enraged ? SLOT9_ENRAGE.damage : 1)),
    recovery: RECOVERY[phase - 1] * (enraged ? SLOT9_ENRAGE.recovery : 1),
    origin: { ...(attack === "ring" ? target : caster) }, yaw: Math.atan2(target.x - caster.x, target.z - caster.z) };
}

export function resolveSlot9Tell(tell: Slot9Tell, elapsed: number, player: Point, guard: Guard) {
  if (elapsed < tell.duration) return "windup";
  const { shape, guard: defense } = SLOT9_ATTACKS[tell.attack];
  const dx = player.x - tell.origin.x, dz = player.z - tell.origin.z;
  if (shape.kind === "ring") {
    const distance = Math.hypot(dx, dz);
    if (distance < shape.inner || distance > shape.outer) return "miss";
  } else {
    const sin = Math.sin(tell.yaw), cos = Math.cos(tell.yaw);
    const front = dx * sin + dz * cos;
    if (front < 0 || front > shape.length || Math.abs(dx * cos - dz * sin) > shape.halfWidth) return "miss";
  }
  if (guard.iframe) return "dodge";
  if (defense === "dodge" || !guard.holding || !guard.facing) return "hit";
  return defense === "parry" && guard.age >= 0 && guard.age < SLOT9_PARRY ? "parry" : "block";
}

export function slot9DefeatNotice(previousHp: number, currentHp: number) {
  return previousHp > 0 && currentHp <= 0 ? slot9RewardNotice() : null;
}
