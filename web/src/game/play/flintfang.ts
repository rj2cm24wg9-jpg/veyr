export const FLINTFANG = {
  name: "Flintfang",
  hp: 140,
  pounce: { range: 5.8, min: 2.2, tell: 1.2, recover: 1.55, dmg: 23, color: 0xf7b24c },
  bite: { range: 2.2, tell: 0.55, recover: 0.8 },
};

export function isFlintfang(flag: string | null, solo: boolean, key: string, kind: string, zone: string): boolean {
  return flag === "1" && solo && key === "hw1" && kind === "blackwolf" && zone === "hunt";
}
