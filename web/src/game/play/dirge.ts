export const DIRGE = {
  name: "Dirge",
  hp: 185,
  curse: { min: 3, range: 9, size: 2.4, tell: 1.3, active: 2.2, recover: 1.6, dmg: 30, color: 0x8aebff, lingerColor: 0xb97cff },
};

export function isDirge(flag: string | null, solo: boolean, key: string, kind: string, zone: string): boolean {
  return flag === "1" && solo && key === "cg1" && kind === "ghost" && zone === "citadel";
}
