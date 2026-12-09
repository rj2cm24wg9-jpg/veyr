/**
 * Small Veyrmarch adapter inspired by three-procedural-locomotion's phase gait.
 * The upstream controller is deliberately not bundled: this keeps our existing
 * lightweight Poser API and avoids a second ground/collision system.
 */
export function advanceHumanGait(phase: number, speed: number, sprint: boolean, dt: number): number {
  if (speed < 0.05) return phase;
  const walk = Math.min(1, Math.max(0, speed / 1.7));
  const run = Math.min(1, Math.max(0, (speed - 1.7) / 1.4));
  const cadence = 1.65 + walk * 0.8 + run * 1.3 + (sprint ? 0.35 : 0);
  return phase + dt * cadence * Math.PI;
}

