const echo = { pulse: 0.25, gap: 1.0 };

export const KENNEL_ECHO = {
  name: "Kennel Echo",
  hp: 145,
  pulseColor: 0xffa43d,
  bark: { min: 2.1, range: 5.5, size: 5.8, width: 0.92, tell: 1.25, active: echo.pulse * 2 + echo.gap, recover: 1.45, dmg: 18, knock: 0, color: 0xffe68a, echo },
};

export function echoBeat(elapsed: number, { pulse, gap }: typeof echo) {
  if (elapsed < pulse) return "first";
  if (elapsed < pulse + gap) return "gap";
  if (elapsed < pulse * 2 + gap) return "second";
  return "done";
}

export function isKennelEcho(flag: string | null, solo: boolean, key: string, kind: string, zone: string): boolean {
  return flag === "1" && solo && key === "kn1" && kind === "kennel_hound" && zone === "kennel";
}
