/**
 * SURV-02: the weather bites. Out in the open the land itself wears you down a little: the night is cold, rain
 * and snow soak through, the Mire's damp gets into everything, and the Wasteland's ash catches in the throat.
 * Each makes hunger drain faster and stamina come back slower. Nothing here touches damage, so a fight is no harder; a long trip simply costs
 * more food unless you came prepared.
 *
 * Preparation answers it: each exposure is kept off by standing near a fire, or by one meal boon that suits it
 * (a hearty stew for a cold night, hot broth against the damp, a miner's pie for the dust). The Hearthkept feast
 * keeps every one away. Indoors there is no weather.
 */
import type { ZoneId } from "../data/zones.ts";

export type Exposure = {
  id: "chill" | "soaked" | "damp" | "ash";
  name: string;
  /** what it does, for the HUD */
  text: string;
  /** what keeps it off, for the HUD */
  ward: string;
  /** multiplier on how fast hunger drains */
  drain: number;
  /** multiplier on stamina recovery */
  stamRegen: number;
  /** meal boons that keep it off */
  boons: readonly string[];
};

export const EXPOSURES: Readonly<Record<Exposure["id"], Exposure>> = {
  chill: { id: "chill", name: "Night chill", text: "Hunger drains faster and stamina is slow to return.", ward: "A fire, or a hearty meal, keeps it off.", drain: 1.35, stamRegen: 0.85, boons: ["hearty", "hearthkept"] },
  soaked: { id: "soaked", name: "Soaked through", text: "Hunger drains faster and stamina is slow to return.", ward: "A fire, or a hearty meal, keeps it off.", drain: 1.3, stamRegen: 0.85, boons: ["hearty", "hearthkept"] },
  damp: { id: "damp", name: "Mire damp", text: "Hunger drains faster and stamina is slow to return.", ward: "A fire, or hot broth or pie, keeps it off.", drain: 1.3, stamRegen: 0.85, boons: ["mending", "hearthkept"] },
  ash: { id: "ash", name: "Ash in the air", text: "Hunger drains faster and stamina is slow to return.", ward: "A fire, or a miner's pie, keeps it off.", drain: 1.3, stamRegen: 0.85, boons: ["stout", "hearthkept"] },
};

/** How close a fire has to be to keep the weather off, in metres. */
export const FIRE_WARD_M = 6;
/** Night runs from 21:00 to 05:00. */
export const isNight = (hour: number) => hour >= 21 || hour < 5;

/**
 * The exposure here and now, before anything wards it off (null indoors, or on a mild dry day). `wet` is true
 * while rain, a storm or snow is falling (WEATHER-01's label), so a front that rolls in starts to bite.
 */
export function exposureAt(zone: ZoneId, indoor: boolean, hour: number, wet: boolean): Exposure | null {
  if (indoor) return null;
  if (zone === "mire") return EXPOSURES.damp;
  if (zone === "waste") return EXPOSURES.ash;
  if (wet) return EXPOSURES.soaked;
  return isNight(hour) ? EXPOSURES.chill : null;
}

/** The weather that actually bites: null when a nearby fire or the right meal keeps it off. */
export function exposure(weather: Exposure | null, nearFire: boolean, boonId: string | null | undefined): Exposure | null {
  if (!weather || nearFire) return null;
  return boonId && weather.boons.includes(boonId) ? null : weather;
}

/** The line said when the weather starts to bite, or stops. */
export function exposureLine(before: Exposure | null, after: Exposure | null): string | null {
  if (before?.id === after?.id) return null;
  if (after) return `${after.name}. ${after.ward}`;
  return before ? `The ${before.name.toLowerCase()} no longer bites.` : null;
}
