export const CINDERHUSH = {
  hp: 185,
  seal: { range: 10, radius: 2.3, tell: 1.75, recover: 1.6, duration: 4, color: 0xdd8cff },
} as const;

export function isCinderhush(flag: string | null, solo: boolean, key: string, kind: string, zone: string): boolean {
  return flag === "1" && solo && key === "wg2" && kind === "ghost" && zone === "waste";
}

export function emberSealUntil(now: number, current: number, iframe: number): number {
  return iframe > 0 ? current : Math.max(current, now + CINDERHUSH.seal.duration);
}
