/**
 * How much of each part of the Painted Dusk sky shows, from the game's one night factor
 * (0 full day, 0.5 the sunset key with the sun 3 degrees up, 1 the sun 4 degrees under or lower).
 */
const ramp = (x: number, a: number, b: number) => {
  const t = Math.min(1, Math.max(0, (x - a) / (b - a)));
  return t * t * (3 - 2 * t);
};

/**
 * Which light the water mirrors: the sun while it is up, else the drawn moon. The glint fades to
 * nothing between the two, so it never jumps across the creek. At sunrise the moon holds on until
 * the sun is over the horizon, so the hand-over is seen rather than happening under the ground.
 */
export function waterLight(night: number, cloud = 0, morning = false) {
  const k = morning ? ramp(night, 0.56, 0.84) : ramp(night, 0.68, 0.86);
  return k < 0.5 ? { moon: false, strength: (1 - 2 * k) * (1 - Math.min(1, cloud * 0.9)) } : { moon: true, strength: (2 * k - 1) * skyPhase(night, cloud).moon };
}

/** `morning` is the same sun coming up: the small lights give way sooner than they came on. */
export function skyPhase(night: number, cloud = 0, morning = false) {
  const clear = 1 - Math.min(1, cloud * 1.3);
  return {
    /** opacity of the painted gradient over the physical atmosphere */
    dome: ramp(night, 0.12, 0.75),
    /** warmth of the horizon: sunset and dawn only */
    dusk: ramp(night, 0.1, 0.45) * (1 - ramp(night, 0.68, 1)),
    moon: ramp(night, 0.45, 0.9) * (1 - Math.min(1, cloud * 0.9)),
    stars: (morning ? ramp(night, 0.7, 1) : ramp(night, 0.55, 0.95)) * clear,
    /** only once it is properly dark, and gone before first light */
    fireflies: morning ? ramp(night, 0.84, 1) : ramp(night, 0.6, 0.92),
    /** what lamps and windows burn at: at dawn they are put out as the sun clears the trees */
    lamps: morning ? Math.min(night, ramp(night, 0.45, 0.95)) : night,
  };
}

/** How hard rain and thunder make the village light up, whatever the hour: a floor under `lamps`. */
export function gloomLamps(precip: number, storm = 0) {
  return Math.min(0.5, ramp(precip, 0.05, 0.6) * 0.4 + storm * 0.15);
}

/** How much the low sun lights the cloud from underneath: only at sunset and sunrise, and a storm smothers it. */
export function underlight(night: number, storm = 0) {
  return skyPhase(night).dusk * (1 - Math.min(1, storm) * 0.8);
}
