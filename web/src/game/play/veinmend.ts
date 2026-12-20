export const VEINMEND = {
  name: "Veinmend",
  hp: 150,
  mend: { tell: 1.65, range: 4.5, size: 0.76, recover: 1.35, cooldown: 3.5, color: 0x8dffad, heal: 30 },
};

export function isVeinmend(flag: string | null, solo: boolean, key: string, kind: string, zone: string) {
  return flag === "1" && solo && key === "mn1" && kind === "blackwolf" && zone === "mine";
}

export function canMend(hp: number, max: number, amount: number) {
  return hp > 0 && hp <= max - amount;
}
