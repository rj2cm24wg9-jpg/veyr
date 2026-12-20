export const KENNEL_WIDOW_ATTACKS = [
  { name: "bite", range: 2.2, tell: 0.9, active: 0.18, recover: 0.8, shape: 2, size: 2.5, width: 0.42, dmg: 16, lunge: 0, tellPose: "crouch", hitPose: "bite", cooldown: 1.4, color: 0xffbd65, unblockable: false },
  { name: "widow_sweep", range: 2.8, tell: 1.25, active: 0.22, recover: 1.2, shape: 0, size: 3.1, dmg: 20, lunge: 0, tellPose: "crouch", hitPose: "bite", cooldown: 1.8, color: 0xd65cff, unblockable: true },
] as const;

export function isKennelWidow(kind: string, key: string, zone: string): boolean {
  return kind === "kennel_hound" && key === "kn3" && zone === "kennel";
}

export function kennelWidowAttack(hp: number, max: number) {
  return KENNEL_WIDOW_ATTACKS[hp <= max / 2 ? 1 : 0];
}
