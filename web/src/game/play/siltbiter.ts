export const SILTBITER = {
  hp: 215,
  bite: { range: 4, tell: 1.6, recover: 1.65, stamina: 35, regenDelay: 1.2, color: 0xf5d253 },
} as const;

export function isSiltbiter(flag: string | null, solo: boolean, key: string, kind: string, zone: string): boolean {
  return flag === "1" && solo && key === "mc2" && kind === "croc" && zone === "mire";
}

export function sappedStamina(stamina: number, iframe: number): number {
  return iframe > 0 ? stamina : Math.max(0, stamina - SILTBITER.bite.stamina);
}
