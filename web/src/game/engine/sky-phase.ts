/**
 * How much of each part of the Painted Dusk sky shows, from the game's one night factor
 * (0 full day, 0.5 the sunset key with the sun 3 degrees up, 1 the sun 4 degrees under or lower).
 */
const ramp = (x: number, a: number, b: number) => {
  const t = Math.min(1, Math.max(0, (x - a) / (b - a)));
  return t * t * (3 - 2 * t);
};

export function skyPhase(night: number, cloud = 0) {
  const clear = 1 - Math.min(1, cloud * 1.3);
  return {
    /** opacity of the painted gradient over the physical atmosphere */
    dome: ramp(night, 0.12, 0.75),
    /** warmth of the horizon: sunset and dawn only */
    dusk: ramp(night, 0.1, 0.45) * (1 - ramp(night, 0.68, 1)),
    moon: ramp(night, 0.45, 0.9) * (1 - Math.min(1, cloud * 0.9)),
    stars: ramp(night, 0.55, 0.95) * clear,
    /** only once it is properly dark */
    fireflies: ramp(night, 0.6, 0.92),
  };
}
