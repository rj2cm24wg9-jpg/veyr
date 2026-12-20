export const SKIRMISHER_FLURRY = {
  tell: 1.05,
  shape: 2,
  width: 1.1,
  color: 0xff416d,
  unblockable: true,
} as const;

export function isStiltCampSkirmisher(kind: string, key: string, zone: string): boolean {
  return kind === "goblin" && key === "g1" && zone === "over";
}

export function skirmisherAttackIndex(hp: number, max: number): 0 | 1 {
  return hp <= max / 2 ? 1 : 0;
}
