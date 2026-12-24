/** What Hearthfen's people call out as you come by: the plain greetings of the hour, and each one's own (data/folk). */
import { FOLK } from "../data/folk/index.ts";
import type { HailTime } from "../systems/dialogue/folk.ts";
import { HAILS } from "./village-life.ts";
import { NOON_HAILS, isMidday } from "./village-noon.ts";
import { EVENING_HAILS, MORNING_HAILS, isEvening, isMorning } from "./village-dusk.ts";

const PLAIN: Record<HailTime, Record<string, string[]>> = { day: HAILS, morning: MORNING_HAILS, noon: NOON_HAILS, evening: EVENING_HAILS };
const hailTime = (hour: number): HailTime => (isEvening(hour) ? "evening" : isMorning(hour) ? "morning" : isMidday(hour) ? "noon" : "day");

const mixed = new Map<string, readonly string[]>();
/** What this person calls out at this hour, their own words and the plain ones turn about; nothing for those who never do. */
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
