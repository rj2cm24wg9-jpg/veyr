export const TWICE_OATHED_ATTACKS = [
  { name: "oath_thrust", range: 3, tell: 0.95, active: 0.22, recover: 0.9, shape: 2, size: 3.2, width: 0.6, dmg: 24, lunge: 5, tellPose: "windup", hitPose: "thrust", cooldown: 1.5, color: 0xffbe61, unblockable: false },
  { name: "oath_overhead", range: 2.5, tell: 1.45, active: 0.25, recover: 1.15, shape: 1, size: 3, half: 0.55, dmg: 28, lunge: 2, knock: 2.6, tellPose: "charge", hitPose: "heavy", cooldown: 2, color: 0xff416d, unblockable: true },
] as const;

export function isTwiceOathed(kind: string, key: string, zone: string): boolean {
  return kind === "black_guard" && key === "bg5" && zone === "keep";
}

export function twiceOathedAttack(hp: number, max: number) {
  return TWICE_OATHED_ATTACKS[hp <= max / 2 ? 1 : 0];
}
