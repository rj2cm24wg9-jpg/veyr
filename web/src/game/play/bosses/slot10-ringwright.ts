export const RINGWRIGHT = {
  hp: 1400,
  scale: 0.6,
  phaseTwoAt: 0.5,
  attacks: {
    fan: { tell: 0.95, recovery: 0.85, damage: 24, reach: 4, halfAngle: Math.PI / 3 },
    ring: { tell: 1.1, recovery: 0.95, damage: 28, inner: 1.8, outer: 4.5 },
  },
} as const;

type Point = Readonly<{ x: number; z: number }>;
type Target = Point & { id: string; dead?: boolean; dodging?: boolean };
type Attack = keyof typeof RINGWRIGHT.attacks;

export function ringwrightPhase(hp: number, maxHp: number): 1 | 2 {
  return hp <= maxHp * RINGWRIGHT.phaseTwoAt ? 2 : 1;
}

export function startRingwrightAttack(phase: 1 | 2, previous: Attack | null, origin: Point, yaw: number, now: number) {
  const attack: Attack = phase === 2 && previous === "fan" ? "ring" : "fan";
  const tuning = RINGWRIGHT.attacks[attack];
  const releaseAt = now + tuning.tell;
  return { attack, origin: { ...origin }, yaw, releaseAt, readyAt: releaseAt + tuning.recovery, released: false };
}

type Move = ReturnType<typeof startRingwrightAttack>;

export function ringwrightWindow(move: Move, now: number) {
  if (!move.released) return "tell";
  return now < move.readyAt ? "recovery" : "ready";
}

export function resolveRingwrightAttack(move: Move, now: number, targets: readonly Target[]) {
  const hits = new Set<string>();
  if (move.released || now < move.releaseAt) return { move, hits };
  const { fan, ring } = RINGWRIGHT.attacks;
  for (const target of targets) {
    if (target.dead || target.dodging) continue;
    const dx = target.x - move.origin.x, dz = target.z - move.origin.z;
    const distance = Math.hypot(dx, dz);
    if (move.attack === "ring") {
      if (distance >= ring.inner && distance <= ring.outer) hits.add(target.id);
    } else {
      const forward = dx * Math.sin(move.yaw) + dz * Math.cos(move.yaw);
      if (distance <= fan.reach && forward >= distance * Math.cos(fan.halfAngle)) hits.add(target.id);
    }
  }
  return { move: { ...move, released: true, readyAt: now + RINGWRIGHT.attacks[move.attack].recovery }, hits };
}
