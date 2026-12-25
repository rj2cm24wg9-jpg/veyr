/**
 * What the worn trinket is doing for the hero, kept by TrinketWear (worn-trinket.ts) and read by the HUD (ui/WornMark.tsx).
 * Everything said here is worked out from the item and from health really lost; nothing here changes either.
 */
import { MODIFIERS, PLAY_ITEMS } from "../data/items.ts";

export type Worn = { def: string; equipped: boolean; mod?: string | null };
/** `on`: put on. `off`: taken off. `kept`: it has just softened a blow by `kept` health. */
export type WornNews = { kind: "on" | "off" | "kept"; id: string; kept: number };
export type WornState = { id: string; news: WornNews | null };

let state: WornState = { id: "", news: null };
const heard = new Set<() => void>();
export const wornNow = () => state;
export const onWorn = (fn: () => void) => { heard.add(fn); return () => { heard.delete(fn); }; };
export function tellWorn(next: Partial<WornState>) {
  state = { ...state, ...next };
  for (const fn of heard) fn();
}

const guards = (id: string) => PLAY_ITEMS[id]?.defence ?? 0;
/** The few words that go beside its picture all the while it is worn. */
export const wornShort = (id: string) => (guards(id) > 0 ? `+${guards(id)}` : "Calm");
/** What to say of it as it goes on, comes off or turns a blow. */
export function wornLine({ kind, id, kept }: WornNews): string {
  const n = guards(id);
  if (kind === "kept") return `Kept off ${kept}`;
  if (n > 0) return `${kind === "on" ? "+" : "\u2212"}${n} defence`;
  return kind === "on" ? "Hounds calm" : "Calm lost";
}

/** The game's armour rule is defence / (defence + 60): how much more of a blow would have landed without the trinket. */
export function keptOff(lost: number, items: readonly Worn[], id: string): number {
  let all = 0;
  for (const i of items) {
    if (!i.equipped) continue;
    const d = PLAY_ITEMS[i.def];
    if (d?.kind === "armour" && d.slot !== "off") all += d.defence;
    if (i.mod) all += MODIFIERS[i.mod]?.def ?? 0;
  }
  const own = guards(id);
  return lost > 0 && own > 0 ? (lost * (all + 60)) / (all - own + 60) - lost : 0;
}
