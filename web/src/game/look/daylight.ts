/**
 * How the open lands are lit and exposed on Medium and above, by the hour, over the plain keys Low is drawn with.
 *
 * The plain keys light shade almost as strongly as sun (about 2.4 to 1) and put a grey card, not the land, in the middle of
 * the picture. Veyrmarch is dark earth, leaves and timber, so its days came out dim and flat. Here the sun is given its
 * lead back (about 4 to 1), the fill is turned down and taken from the blue of the sky, and the lens opens to suit.
 */
export type Daylight = {
  /** shares of the plain sun, hemisphere and sky-environment light */
  sun: number; hemi: number; env: number;
  /** stops of exposure over the plain keys */
  ev: number;
  /** how much of the blue of the sky the fill takes on, 0 to 1 */
  blue: number;
  /** strength of the violet light in the shade (engine/shading.ts): fuller the lower the sun, whose shade covers more; 0 under a roof */
  fill: number;
};
type Key = Daylight & { h: number };

const KEYS: readonly Key[] = [
  { h: 0, sun: 30, hemi: 2.4, env: 2, ev: 0, blue: 0.4, fill: 1.25 },
  { h: 5, sun: 15, hemi: 1.6, env: 1.7, ev: 0, blue: 0.4, fill: 1.5 },
  { h: 6.2, sun: 1.5, hemi: 0.5, env: 0.8, ev: 0.6, blue: 0.75, fill: 1.75 },
  { h: 7.6, sun: 1.3, hemi: 0.42, env: 0.88, ev: 0.75, blue: 0.75, fill: 1.7 },
  { h: 12.5, sun: 1.2, hemi: 0.4, env: 0.9, ev: 0.75, blue: 0.75, fill: 1.4 },
  { h: 17, sun: 1.3, hemi: 0.42, env: 0.88, ev: 0.75, blue: 0.75, fill: 1.8 },
  { h: 19.4, sun: 1.5, hemi: 0.5, env: 0.8, ev: 0.6, blue: 0.75, fill: 1.8 },
  { h: 20.6, sun: 15, hemi: 1.6, env: 1.7, ev: 0, blue: 0.4, fill: 1.6 },
  { h: 24, sun: 30, hemi: 2.4, env: 2, ev: 0, blue: 0.4, fill: 1.25 },
];

/**
 * After dark the key light is the moon. The plain keys leave it where the sun is, under the ground, so moonlight reached
 * nothing that faces up. It comes from the drawn moon's bearing (engine/sky-dusk.ts), but higher, over the trees.
 */
export const MOON_KEY = [0.166, 0.67, 0.735] as const;
/** Shares of the key light at a sun `el` degrees high: the sun's own dies as it sets, the moon's comes once that is gone. */
export function keyShare(el: number) {
  const s = (a: number, b: number) => {
    const t = Math.min(1, Math.max(0, (el - a) / (b - a)));
    return t * t * (3 - 2 * t);
  };
  return el > -3.5 ? { moon: false, k: s(-3.5, 1.5) } : { moon: true, k: 1 - s(-9, -3.5) };
}

/** The fill at `blue` 1: what the sky's light does to a colour. */
export const SKY_FILL = [0.86, 0.97, 1.2] as const;

const now: Daylight = { sun: 1, hemi: 1, env: 1, ev: 0, blue: 0, fill: 0 };
/** The light at hour `h` (0 to 24). The object is reused: read it at once. */
export function daylight(h: number): Daylight {
  let i = 0;
  while (i < KEYS.length - 2 && KEYS[i + 1].h <= h) i++;
  const a = KEYS[i], b = KEYS[i + 1], t = Math.min(1, Math.max(0, (h - a.h) / (b.h - a.h)));
  for (const k of ["sun", "hemi", "env", "ev", "blue", "fill"] as const) now[k] = a[k] + (b[k] - a[k]) * t;
  return now;
}

/**
 * Stops of exposure by land, over the hour's: one lens cannot serve both Hearthfen's dark leaves and Harrenvale's pale
 * plaster and cobbles, which the common setting burned out.
 */
const LENS: Record<string, number> = { kingdom: -0.42 };
export function lens(zone: string) {
  return LENS[zone] ?? 0;
}

/** Under a roof: the plain keys are near black in the deep places, so each gets the fill and the lens its own fires need. */
const ROOMS: Record<string, Daylight> = {
  castle: { sun: 1.25, hemi: 0.9, env: 1.1, ev: 0.35, blue: 0, fill: 0 },
  keep: { sun: 1.5, hemi: 1.45, env: 1.6, ev: 1.25, blue: 0.3, fill: 0 },
  citadel: { sun: 1.3, hemi: 1.5, env: 1.6, ev: 1.15, blue: 0.2, fill: 0 },
  kennel: { sun: 1.1, hemi: 1.3, env: 1.4, ev: 0.95, blue: 0, fill: 0 },
};
const ROOM: Daylight = { sun: 1.1, hemi: 1, env: 1.2, ev: 0.6, blue: 0, fill: 0 };
export function roomLight(zone: string): Daylight {
  return ROOMS[zone] ?? ROOM;
}
