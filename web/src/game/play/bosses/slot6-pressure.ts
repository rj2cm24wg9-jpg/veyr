export const SLOT6_PRESSURE = {
  hp: 1100,
  scale: 0.6,
  damage: 23,
  tellSeconds: 0.85,
  recoverySeconds: 0.85,
  reach: 5,
  halfWidth: 1.1,
} as const;

type Point = Readonly<{ x: number; z: number }>;
type Target = Point & { id: string; dead?: boolean };

export function beginPressure(origin: Point, yaw: number, now: number) {
  const releaseAt = now + SLOT6_PRESSURE.tellSeconds;
  return {
    origin: { ...origin },
    yaw,
    releaseAt,
    readyAt: releaseAt + SLOT6_PRESSURE.recoverySeconds,
    released: false,
  };
}

type Pressure = ReturnType<typeof beginPressure>;

export function pressurePhase(move: Pressure, now: number) {
  if (!move.released) return "tell";
  return now < move.readyAt ? "recovery" : "ready";
}

export function resolvePressure(move: Pressure, now: number, targets: readonly Target[]) {
  const hits = new Set<string>();
  if (move.released || now < move.releaseAt) return { move, hits };
  const sin = Math.sin(move.yaw), cos = Math.cos(move.yaw);
  for (const target of targets) {
    if (target.dead) continue;
    const dx = target.x - move.origin.x, dz = target.z - move.origin.z;
    const forward = dx * sin + dz * cos;
    const sideways = dx * cos - dz * sin;
    if (forward > 0 && forward <= SLOT6_PRESSURE.reach && Math.abs(sideways) <= SLOT6_PRESSURE.halfWidth)
      hits.add(target.id);
  }
  return { move: { ...move, released: true }, hits };
}
