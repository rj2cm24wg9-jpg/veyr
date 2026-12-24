/**
 * VOICE-03: everybody with words of their own, one file each. To give a person a voice, a temper and something to talk
 * about: add a file here, list it below, and follow tools/voice/README.md to have it spoken.
 */
import type { Folk, HailTime } from "../../systems/dialogue/folk.ts";
import { HAILS } from "../../play/village-life.ts";
import { NOON_HAILS, isMidday } from "../../play/village-noon.ts";
import { EVENING_HAILS, MORNING_HAILS, isEvening, isMorning } from "../../play/village-dusk.ts";

const all: Folk[] = [];

export const FOLK: Readonly<Record<string, Folk>> = Object.fromEntries(all.map((f) => [f.id, f]));

const PLAIN: Record<HailTime, Record<string, string[]>> = { day: HAILS, morning: MORNING_HAILS, noon: NOON_HAILS, evening: EVENING_HAILS };
const hailTime = (hour: number): HailTime => (isEvening(hour) ? "evening" : isMorning(hour) ? "morning" : isMidday(hour) ? "noon" : "day");

const mixed = new Map<string, readonly string[]>();
/** What this person calls out as you come by at this hour: their plain greetings and their own, turn about. */
export function hailsOf(id: string, hour: number): readonly string[] | undefined {
  const time = hailTime(hour), key = `${time} ${id}`;
  let set = mixed.get(key);
  if (!set) {
    const plain = PLAIN[time][id], own = FOLK[id]?.hails?.[time] ?? [];
    if (!plain) return undefined;
    const out: string[] = [];
    for (let i = 0; i < Math.max(plain.length, own.length); i++) out.push(...own.slice(i, i + 1), ...plain.slice(i, i + 1));
    mixed.set(key, (set = out));
  }
  return set;
}
