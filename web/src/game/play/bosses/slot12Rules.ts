export const MUSTERER = {
  name: "The Musterer — PROPOSAL",
  hp: 1850,
  scale: 0.65,
  zone: "waste",
  x: -108,
  z: -12,
  radius: 13,
  parry: 0.22,
  phaseTwo: 0.6,
  enrage: 0.2,
  recovery: 0.95,
  enragedRecovery: 0.75,
} as const;

export const MUSTER_ATTACKS = {
  cut: { label: "Staff cut — block, parry or dodge", tell: 0.85, length: 3.7, halfWidth: 1.55, damage: 28, guard: "parry" },
  thrust: { label: "Staff thrust — block or dodge", tell: 1.05, length: 5.2, halfWidth: 0.85, damage: 32, guard: "block" },
  lane: { label: "Grave lane — move aside or dodge", tell: 1.45, length: 24, halfWidth: 2.15, damage: 34, guard: "dodge" },
  wave: { label: "Answer the roll — reinforcements", tell: 1.15, length: 0, halfWidth: 0, damage: 0, guard: "none" },
  add: { label: "Skeleton cut — block or dodge", tell: 0.75, length: 2.65, halfWidth: 1, damage: 12, guard: "block" },
} as const;

export type MusterMove = keyof typeof MUSTER_ATTACKS;
export type MusterTell = { move: MusterMove; x: number; z: number; yaw: number; remaining: number };

export function musterParty(n: number) {
  const fighters = Math.min(4, Math.max(1, Math.round(n) || 1));
  return { max: Math.round(MUSTERER.hp * (1 + MUSTERER.scale * (fighters - 1))), adds: fighters >= 3 ? 2 : 1 };
}

export function musterPhase(hp: number, max: number) {
  return hp <= max * MUSTERER.enrage ? 3 : hp <= max * MUSTERER.phaseTwo ? 2 : 1;
}

export function musterHits(tell: MusterTell, x: number, z: number) {
  const { length, halfWidth } = MUSTER_ATTACKS[tell.move];
  const dx = x - tell.x;
  const dz = z - tell.z;
  const along = dx * Math.sin(tell.yaw) + dz * Math.cos(tell.yaw);
  const across = dx * Math.cos(tell.yaw) - dz * Math.sin(tell.yaw);
  return length > 0 && along >= 0 && along <= length && Math.abs(across) <= halfWidth;
}

export class MusterSchedule {
  phase = 1;
  private waved = false;
  private attacks = 0;
  private melee = 0;

  next(hp: number, max: number, addReady: boolean): MusterMove {
    this.phase = musterPhase(hp, max);
    if (this.phase >= 2 && !this.waved) {
      this.waved = true;
      this.attacks = 0;
      return "wave";
    }
    if (this.phase >= 2 && this.attacks >= 2) {
      this.attacks = 0;
      return "lane";
    }
    if (addReady && this.attacks === 1) {
      this.attacks++;
      return "add";
    }
    this.attacks++;
    return this.melee++ % 2 === 0 ? "cut" : "thrust";
  }

  recovery() {
    return this.phase === 3 ? MUSTERER.enragedRecovery : MUSTERER.recovery;
  }
}
