export const BRASSRAIL_NIP_TELL = { coneYawOffset: Math.PI } as const;

export const BRASSRAIL_DASH = {
  name: "rail dash", range: 3.4, tell: 0.95, active: 0.35, recover: 0.85,
  shape: 2, size: 3.8, width: 0.7, dmg: 11, lunge: 9, knock: 1.4, cooldown: 1.2,
  tellPose: "crouch", hitPose: "pounce", color: 0xff416d, unblockable: true,
} as const;

export function isBrassrailGnawer(kind: string, key: string, zone: string): boolean {
  return kind === "mouse" && key === "dm3" && zone === "castle";
}

export function brassrailAttackIndex(hp: number, max: number): 0 | 1 {
  return hp <= max / 2 ? 1 : 0;
}
