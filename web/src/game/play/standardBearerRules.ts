export const STANDARD_BEARER_PHASE_TWO = 0.5;

export const STANDARD_BEARER_ATTACKS = [
  { name: "plant", range: 3.4, tell: 1.35, active: 0.3, recover: 1.5, shape: 0, size: 4.2, dmg: 48, lunge: 0, knock: 3.6, tellPose: "charge", hitPose: "heavy", ground: true, unblockable: true, cooldown: 2.4, color: 0xff5845 },
  { name: "pike", range: 4.4, tell: 1.0, active: 0.3, recover: 1.0, shape: 2, size: 5.0, width: 0.8, dmg: 40, lunge: 0, knock: 2.8, tellPose: "windup", hitPose: "thrust", cooldown: 1.8, color: 0xffbd65 },
] as const;

export function standardBearerCanUse(attack: string, hp: number, max: number): boolean {
  return attack !== "plant" || hp <= max * STANDARD_BEARER_PHASE_TWO;
}
