import { ITEMS } from "../data/items.ts";
import { QUESTS } from "../data/quests.ts";
import type { Lead } from "../engine/waymark.ts";

/**
 * What the quest behind an objective line pays, by its step or by the giver one is sent to; "" for a line that is no quest's.
 * Two quests may word a step alike: the one that is `live` is meant.
 */
export function payFor(objective: string, live: (quest: string) => boolean = () => false): string {
  const asks = QUESTS.filter((d) => d.steps.some((s) => s.text === objective));
  const q = asks.find((d) => live(d.id)) ?? asks[0] ?? QUESTS.find((d) => objective.toLowerCase() === `speak to ${d.giver}`);
  if (!q) return "";
  const { xp, crowns, items } = q.rewards;
  return [`${xp} XP`, `${crowns} crowns`, ...items.map(([id, n]) => (n > 1 ? `${n} × ${ITEMS[id].name}` : ITEMS[id].name))].join(", ");
}

/** A newcomer's first step is the noticeboard's to give (systems/first-loop.ts): the ford does not talk over it. */
const FIRST = QUESTS.find((q) => q.id === "q_bell")!.steps[0].text;

const EDGE = QUESTS.find((q) => q.id === "q_bell")!.steps[1].text;

/** The objective as the ford tells it (engine/waymark.ts): "Thin the wolves (120 XP, 25 crowns, 2 × Leather)". `flint` is the nearest, while a knife wants more. */
export function fordLead(o: { text: string; at: { x: number; z: number } | null }, live?: (quest: string) => boolean, flint?: () => { x: number; z: number } | null): Lead | null {
  if (!o.text || o.text === FIRST) return null;
  const pay = payFor(o.text, live);
  const seek = o.text === EDGE ? (flint?.() ?? null) : /^(Gather|Bring) /.test(o.text) ? o.at : null;
  return { at: o.at, said: pay ? `${o.text} (${pay})` : o.text, seek };
}
