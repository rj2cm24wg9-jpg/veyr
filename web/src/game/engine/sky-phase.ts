/**
 * How much of each part of the Painted Dusk sky shows, from the game's one night factor
 * (0 full day, 0.5 the sunset key with the sun 3 degrees up, 1 the sun 4 degrees under or lower).
 */
const ramp = (x: number, a: number, b: number) => {
  const t = Math.min(1, Math.max(0, (x - a) / (b - a)));
  return t * t * (3 - 2 * t);
};

/**
 * Which light the water mirrors: the sun until it has set, then the drawn moon. The glint fades
 * to nothing between the two, so it never jumps across the creek.
 */
export function waterLight(night: number, cloud = 0) {
  const k = ramp(night, 0.68, 0.86);
  return k < 0.5 ? { moon: false, strength: 1 - 2 * k } : { moon: true, strength: (2 * k - 1) * skyPhase(night, cloud).moon };
}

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
