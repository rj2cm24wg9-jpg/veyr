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
export function waterLight(night: number, cloud = 0, morning = false, lit = 1) {
  const k = morning ? ramp(night, 0.56, 0.84) : ramp(night, 0.68, 0.86);
  return k < 0.5 ? { moon: false, strength: (1 - 2 * k) * (1 - Math.min(1, cloud * 0.9)) } : { moon: true, strength: (2 * k - 1) * skyPhase(night, cloud).moon * lit };
}

/** `morning` is the same sun coming up: the small lights give way sooner than they came on. */
export function skyPhase(night: number, cloud = 0, morning = false) {
  const clear = 1 - Math.min(1, cloud * 1.3);
  return {
    /** opacity of the painted gradient over the physical atmosphere */
    // it comes in early at both ends of the day: gold in the late afternoon, rose well into the morning
    dome: morning ? ramp(night, 0.02, 0.6) : ramp(night, 0.02, 0.62),
    /** warmth of the horizon: sunset and dawn only */
    dusk: (morning ? ramp(night, 0.02, 0.35) : ramp(night, 0.02, 0.4)) * (1 - ramp(night, 0.68, 1)),
    moon: ramp(night, 0.45, 0.9) * (1 - Math.min(1, cloud * 0.9)),
    stars: (morning ? ramp(night, 0.7, 1) : ramp(night, 0.55, 0.95)) * clear,
    /** only once it is properly dark, and gone before first light */
    fireflies: morning ? ramp(night, 0.84, 1) : ramp(night, 0.6, 0.92),
    /** what lamps and windows burn at: lit as the gold leaves the sky, put out as the sun clears the trees */
    lamps: morning ? Math.min(night, ramp(night, 0.45, 0.95)) : ramp(night, 0.25, 0.8),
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

/** Nights from one full moon to the next: short enough to be seen turning in an evening or two of play. */
export const MOON_MONTH = 8;

/**
 * The moon over a world, from its day count and hour, so everyone in a shared world sees the same one.
 * A night runs noon to noon, so the shape never changes at midnight, and a new world's first night is
 * full. `angle` is 0 at new moon and pi at full; `lit` is the share of the face in sunlight.
 */
export function moonPhase(day: number, hour: number) {
  const night = Math.floor(day) + (hour >= 12 ? 1 : 0);
  const age = (((night + 2) % MOON_MONTH) + MOON_MONTH) % MOON_MONTH;
  const angle = (age / MOON_MONTH) * Math.PI * 2;
  return { angle, lit: (1 - Math.cos(angle)) / 2 };
}

/**
 * What the moon does to the night's own light: factors for the key light and the sky fill. A new moon
 * leaves the lamps to do the work, a full one is a little brighter than the old fixed night, and by
 * day both are 1.
 */
export function moonlight(lit: number, night: number) {
  const k = ramp(night, 0.6, 1);
  return { key: 1 + k * (0.45 + 0.8 * lit - 1), fill: 1 + k * (0.8 + 0.25 * lit - 1) };
}
