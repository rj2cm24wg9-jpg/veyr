export const SILTBOUND = {
  name: "Siltbound",
  hp: 180,
  ring: { min: 2.4, range: 3.5, size: 3.6, tell: 1.35, recover: 1.7, dmg: 31, color: 0x9ce5cf },
};

export function isSiltbound(flag: string | null, solo: boolean, key: string, kind: string, zone: string): boolean {
  return flag === "1" && solo && key === "md3" && kind === "drowned" && zone === "mire";
}
