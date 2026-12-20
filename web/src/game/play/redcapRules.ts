export const REDCAP_PROPOSAL = {
  phaseTwoAt: 0.5,
  sweep: { name: "redcap-low-sweep", tell: 1.05, color: 0x65c6ff },
} as const;

export function pickRedcapAttack<T extends { name: string }>(
  eligible: readonly T[], hp: number, maxHp: number, last: string,
): T | null {
  const sweep = REDCAP_PROPOSAL.sweep.name;
  if (hp <= maxHp * REDCAP_PROPOSAL.phaseTwoAt && last !== sweep) {
    const low = eligible.find((attack) => attack.name === sweep);
    if (low) return low;
  }
  return eligible.find((attack) => attack.name !== sweep) ?? null;
}
