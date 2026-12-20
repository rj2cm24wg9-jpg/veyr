export const WAYLAY = {
  name: "Waylay",
  hp: 170,
  sweep: { min: 2.4, range: 3.45, size: 3.8, half: 1.15, tell: 1.3, trackUntil: 0.25, recover: 1.45, dmg: 24, color: 0xffcd74 },
};

export function isWaylay(flag: string | null, solo: boolean, key: string, kind: string, zone: string): boolean {
  return flag === "1" && solo && key === "kd1" && kind === "deserter" && zone === "kingdom";
}
