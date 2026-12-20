export const MIREGLARE = {
  hp: 175,
  gaze: { range: 4.5, tell: 1.65, recover: 1.5, damage: 24, color: 0xb9a0ff, forward: 0.5 },
} as const;

export function isMireglare(flag: string | null, solo: boolean, key: string, kind: string, zone: string): boolean {
  return flag === "1" && solo && key === "md4" && kind === "drowned" && zone === "mire";
}

export function meetsGaze(yaw: number, dx: number, dz: number): boolean {
  const distance = Math.hypot(dx, dz);
  return distance <= MIREGLARE.gaze.range &&
    Math.sin(yaw) * dx + Math.cos(yaw) * dz >= distance * MIREGLARE.gaze.forward;
}
