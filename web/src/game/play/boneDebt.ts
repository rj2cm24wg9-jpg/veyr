export const BONE_DEBT = {
  hp: 205, range: 8, min: 3.5, radius: 2.15, tell: 1.7, recover: 1.35,
  duration: 3, damage: 28, color: 0xe3abff,
} as const;

export function isBoneDebt(flag: string | null, solo: boolean, key: string, kind: string, zone: string): boolean {
  return flag === "1" && solo && key === "ws7" && kind === "skeleton" && zone === "waste";
}

export function catchesBoneDebt(distance: number, iframe: number): boolean {
  return distance <= BONE_DEBT.radius && iframe <= 0;
}
