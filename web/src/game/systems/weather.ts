// WEATHER-01: living weather. Pure rules, no browser or three.js.
//
// The weather is a function of (world, world time, land): nothing is stored and nothing is sent. Every
// player in a Realm already shares the world's day and hour (vm_heartbeat), so every player works out the
// same sky without a new message, a new table or a runner. Sleeping moves the clock and therefore the
// weather with it; the game eases what is drawn (stepToward) so that a jump in time reads as a front
// arriving, not as a cut.

/** What the sky is doing, each part 0..1. */
export type Weather = {
  /** cloud cover: dims the sun, greys the sky, hides the stars */
  cloud: number;
  /** falling rain (or snow in a cold land) */
  precip: number;
  /** thunder and lightning; only ever above 0 in heavy rain */
  storm: number;
  /** ground mist: mostly at dawn, in wet lands */
  fog: number;
  /** how hard the wind blows: grass, trees, the slant of the rain */
  wind: number;
};

export type WeatherLabel = "clear" | "overcast" | "rain" | "storm" | "fog" | "snow";

const SEASONS = ["spring", "summer", "autumn", "winter"] as const;
export type Season = typeof SEASONS[number];
export const DAYS_PER_SEASON = 3;
const HOURS_PER_SEASON = DAYS_PER_SEASON * 24;

/** The Realm calendar starts on day 1. Time for the existing weather fronts is unchanged. */
export function seasonAt(hours: number): Season {
  return SEASONS[Math.floor(Math.max(0, hours - 24) / HOURS_PER_SEASON) % SEASONS.length];
}

/** Blend the light during the last six hours before a new season. */
export function seasonBlend(hours: number): number {
  const elapsed = Math.max(0, hours - 24) % HOURS_PER_SEASON;
  return smooth(HOURS_PER_SEASON - 6, HOURS_PER_SEASON, elapsed);
}

export function nextSeason(season: Season): Season {
  return SEASONS[(SEASONS.indexOf(season) + 1) % SEASONS.length];
}

export function seasonLine(season: Season): string {
  switch (season) {
    case "spring": return "Spring returns to Hearthfen.";
    case "summer": return "Summer settles over Hearthfen.";
    case "autumn": return "Autumn comes to Hearthfen.";
    case "winter": return "Winter settles over Hearthfen.";
  }
}

/** How a land's weather leans. */
export type Climate = {
  /** how often fronts bring rain, 0 (never) .. 1 (always) */
  wet: number;
  /** how readily heavy rain turns to thunder */
  storm: number;
  /** how readily dawn mist forms */
  fog: number;
  /** the land's resting wind */
  wind: number;
  /** rain never falls below this (the Black Keep stands under a storm that does not pass) */
  floor?: number;
  /** precipitation falls as snow */
  cold?: boolean;
};

export const CLEAR: Weather = { cloud: 0, precip: 0, storm: 0, fog: 0, wind: 0.25 };

export const CLIMATE: Record<string, Climate> = {
  over: { wet: 0.5, storm: 0.6, fog: 0.55, wind: 0.3 },
  kingdom: { wet: 0.42, storm: 0.55, fog: 0.35, wind: 0.42 },
  hunt: { wet: 0.56, storm: 0.55, fog: 0.8, wind: 0.26 },
  mire: { wet: 0.66, storm: 0.5, fog: 0.95, wind: 0.14 },
  keep: { wet: 1, storm: 0.85, fog: 0.1, wind: 0.6, floor: 0.7 },
  // the Wasteland has its own falling ash (zones/waste.ts): no rain there, only wind and a heavy sky
  waste: { wet: 0, storm: 0, fog: 0.35, wind: 0.7 },
};

const clamp01 = (v: number) => (v < 0 ? 0 : v > 1 ? 1 : v);
const smooth = (a: number, b: number, v: number) => {
  const t = clamp01((v - a) / (b - a));
  return t * t * (3 - 2 * t);
};

/** A world's own weather: the same text always gives the same number. */
export function weatherSeed(text: string): number {
  let h = 2166136261;
  for (let i = 0; i < text.length; i++) h = Math.imul(h ^ text.charCodeAt(i), 16777619);
  return h >>> 0;
}

function lattice(seed: number, i: number): number {
  let h = Math.imul(seed ^ Math.imul(i | 0, 0x9e3779b1), 0x85ebca6b);
  h ^= h >>> 15;
  h = Math.imul(h, 0xc2b2ae35);
  h ^= h >>> 13;
  return (h >>> 0) / 4294967296;
}

/** Smooth 1D noise, 0..1, the same for the same (seed, x). */
function noise(seed: number, x: number): number {
  const i = Math.floor(x);
  const f = x - i;
  const a = lattice(seed, i), b = lattice(seed, i + 1);
  return a + (b - a) * f * f * (3 - 2 * f);
}

/**
 * The weather over a land at a moment. `hours` is world time: day * 24 + hour of the day.
 * Fronts are several hours wide (an hour is 90 s of play), so rain lasts minutes, not seconds.
 */
export function weatherAt(seed: number, hours: number, climate: Climate, snow = false): Weather {
  const front = noise(seed, hours / 5) * 0.8 + noise(seed ^ 0x51ed27, hours / 2.2) * 0.2;
  // the wetter the land, the lower a front has to be to cloud over and then to rain
  const rainAt = 0.86 - climate.wet * 0.46;
  let cloud = smooth(rainAt - 0.24, rainAt - 0.02, front);
  let precip = climate.wet <= 0 ? 0 : smooth(rainAt, rainAt + 0.16, front);
  if (climate.floor) {
    precip = Math.max(precip, climate.floor);
    cloud = Math.max(cloud, 0.9);
  }
  const charge = noise(seed ^ 0x2f6b1d, hours / 3.1);
  // thunder follows the front itself (not the rain it makes), so it builds no faster than the cloud does
  const storm = (climate.wet <= 0 ? 0 : smooth(rainAt + 0.1, rainAt + 0.3, front)) * smooth(1 - climate.storm, 1 - climate.storm + 0.35, charge);
  const hod = ((hours % 24) + 24) % 24;
  // mist gathers before first light and burns off through the morning
  const dawn = smooth(2.5, 5, hod) * (1 - smooth(7.5, 10, hod));
  const damp = noise(seed ^ 0x7a3c95, hours / 9);
  const mist = dawn * smooth(1 - climate.fog, 1 - climate.fog + 0.22, damp) * (1 - precip);
  const fog = Math.max(mist, precip * 0.32);
  const gust = noise(seed ^ 0x13c0de, hours / 2.3);
  const wind = clamp01(climate.wind * 0.6 + gust * 0.3 + precip * 0.22 + storm * 0.3);
  return { cloud: Math.max(cloud, precip, storm), precip, storm: snow ? 0 : storm, fog, wind };
}

/** The one word for the sky, for the HUD line and the harness. */
export function weatherLabel(w: Weather, cold = false): WeatherLabel {
  if (w.storm > 0.45) return "storm";
  if (w.precip > 0.12) return cold ? "snow" : "rain";
  if (w.fog > 0.45) return "fog";
  if (w.cloud > 0.55) return "overcast";
  return "clear";
}

/** Eases `cur` toward `to` in place: fronts arrive over `seconds`, whatever the clock just did. */
export function stepToward(cur: Weather, to: Weather, dt: number, seconds = 9): Weather {
  const k = 1 - Math.exp(-Math.max(0, dt) / seconds);
  cur.cloud += (to.cloud - cur.cloud) * k;
  cur.precip += (to.precip - cur.precip) * k;
  cur.storm += (to.storm - cur.storm) * k;
  cur.fog += (to.fog - cur.fog) * k;
  cur.wind += (to.wind - cur.wind) * k;
  return cur;
}

/** A fixed sky for the harness and for scripted scenes. */
export function fixedWeather(label: WeatherLabel): Weather {
  switch (label) {
    case "overcast": return { cloud: 0.85, precip: 0, storm: 0, fog: 0.1, wind: 0.4 };
    case "rain": return { cloud: 0.95, precip: 0.7, storm: 0, fog: 0.25, wind: 0.5 };
    case "snow": return { cloud: 0.9, precip: 0.7, storm: 0, fog: 0.3, wind: 0.35 };
    case "storm": return { cloud: 1, precip: 1, storm: 1, fog: 0.3, wind: 0.95 };
    case "fog": return { cloud: 0.5, precip: 0, storm: 0, fog: 0.95, wind: 0.1 };
    default: return { ...CLEAR };
  }
}

/** What a player is told when the sky changes; null when the change is not worth a line. */
export function weatherLine(from: WeatherLabel, to: WeatherLabel): string | null {
  if (from === to) return null;
  if (to === "storm") return "Thunder rolls. A storm is breaking.";
  if (to === "rain") return from === "storm" ? "The thunder moves off. The rain keeps on." : "The sky darkens. Rain is coming in.";
  if (to === "snow") return "Snow begins to fall.";
  if (to === "fog") return "Mist is rising off the ground.";
  if (to === "clear" || to === "overcast") {
    if (from === "snow") return "The snow stops falling.";
    if (from === "rain" || from === "storm") return "The rain eases. The air smells of wet earth.";
    if (from === "fog") return "The mist burns off.";
  }
  return null;
}

/**
 * When the next lightning stroke falls, in seconds from the last one: storms at full strength strike
 * every 6-16 s, a storm that is only gathering every 14-36 s. `r` is 0..1.
 */
export function lightningGap(storm: number, r: number): number {
  const s = clamp01(storm);
  return (14 - 8 * s) + r * (22 - 12 * s);
}
