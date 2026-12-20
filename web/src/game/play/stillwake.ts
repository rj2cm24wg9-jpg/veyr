export const STILLWAKE = {
  hp: 270,
  listen: { range: 4.6, tell: 2.2, recover: 1.5, threshold: 0.65, color: 0x78e4ff, damage: 30 },
};

export function isStillwake(flag: string | null, solo: boolean, key: string, kind: string, zone: string) {
  return flag === "1" && solo && key === "wz1" && kind === "zombie" && zone === "waste";
}

export function brokeStillness(previous: boolean, dx: number, dz: number) {
  return previous || Math.hypot(dx, dz) > STILLWAKE.listen.threshold;
}
