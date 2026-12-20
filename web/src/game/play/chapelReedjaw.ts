export const REEDJAW_BITE_TELL = { tellYawOffset: Math.PI } as const;

export const REEDJAW_SWEEP = {
  name: "tail sweep", range: 2.8, tell: 1.18, active: 0.35, recover: 1.15,
  shape: 0, size: 3.15, dmg: 26, lunge: 0, knock: 2.6, cooldown: 2,
  tellPose: "crouch", hitPose: "tail", color: 0xff416d, unblockable: true,
} as const;

export function isChapelReedjaw(kind: string, key: string, zone: string): boolean {
  return kind === "croc" && key === "mc1" && zone === "mire";
}

export function reedjawAttackIndex(hp: number, max: number): 0 | 1 {
  return hp <= max / 2 ? 1 : 0;
}
