export const BEACON_DESERTER_HALF_HEALTH = 0.5;

export function isBeaconDeserter(kind: string, key: string): boolean {
  return kind === "deserter" && key === "kd1";
}

export const BEACON_DESERTER_ATTACKS = [
  { name: "thrust", range: 3.4, tell: 1, active: 0.22, recover: 0.9, shape: 2, size: 3.8, width: 0.65, dmg: 13, lunge: 0, tellPose: "windup", hitPose: "thrust", cooldown: 1.5, color: 0xffbd65 },
  { name: "sweep", range: 2.8, tell: 1.3, active: 0.25, recover: 1.35, shape: 1, size: 3.4, half: 1.1, dmg: 18, lunge: 0, knock: 2, tellPose: "charge", hitPose: "light2", cooldown: 1.8, color: 0xff5845, unblockable: true },
] as const;

export function beaconDeserterAttack(hp: number, max: number): string {
  return BEACON_DESERTER_ATTACKS[hp <= max * BEACON_DESERTER_HALF_HEALTH ? 1 : 0].name;
}
