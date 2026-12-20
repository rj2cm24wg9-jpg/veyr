export const CUTPURSE_RETREAT = { seconds: 0.36, speed: 4 } as const;
export const CUTPURSE_SLASH_TELL = { tell: 0.68, tellYawOffset: Math.PI } as const;
export const CUTPURSE_CROSSCUT = {
  name: "crosscut", range: 3.8, tell: 0.98, active: 0.3, recover: 0.9,
  shape: 1, size: 4, half: 1.05, dmg: 17, lunge: 6, cooldown: 1.4,
  tellPose: "windup", hitPose: "heavy", color: 0xff416d, tellYawOffset: Math.PI, unblockable: true,
} as const;

export function isWestRiseCutpurse(kind: string, key: string, zone: string): boolean {
  return kind === "bandit" && key === "kb6" && zone === "kingdom";
}

export function cutpurseMove(hp: number, max: number, retreatLeft: number | null): "slash" | "retreat" | "crosscut" {
  if (hp > max / 2) return "slash";
  return retreatLeft === 0 ? "crosscut" : "retreat";
}
