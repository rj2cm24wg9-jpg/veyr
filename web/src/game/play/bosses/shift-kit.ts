import type { ItemDef } from "../../data/items.ts";
import type { PlayerState } from "../env.ts";

/**
 * What a player's own gear does against the Shift Below (its spec's "proposed full set effects"). Nothing here changes
 * an item: no set is a required key, pieces mix, and two pieces already give the smaller half.
 *  steel   the chain is taken on the plate: two pieces soften it, five swallow one whole lash, then need a while
 *  silver  footwork: a dodge leaves you quick for a moment, longer and faster with all five
 *  Bram's Maul   a heavy swing staggers the cage
 */
export const KIT = {
  steel: { cut: 0.6, cool: 12 },
  silver: { two: { pace: 1.18, t: 1.1 }, five: { pace: 1.35, t: 1.8 } },
  maul: { id: "wpn_bram_maul", stagger: 2, cool: 12 },
} as const;

const SETS = { s: "arm_steel_", v: "arm_home_silver_" } as const;

/** Pieces of steel and silver worn (not the shield), as other clients receive it: "s5", "s2v3", or undefined. */
export function kitOf(worn: Pick<ItemDef, "id" | "slot">[]): string | undefined {
  const n = (pre: string) => worn.filter((d) => d.slot !== "off" && d.id.startsWith(pre)).length;
  const code = (Object.keys(SETS) as (keyof typeof SETS)[]).map((k) => (n(SETS[k]) > 1 ? k + n(SETS[k]) : "")).join("");
  return code || undefined;
}

/** 0 (fewer than two pieces), 2 or 5. */
export function pieces(q: Pick<PlayerState, "kit">, set: keyof typeof SETS): 0 | 2 | 5 {
  const n = Number(new RegExp(`${set}(\\d)`).exec(q.kit ?? "")?.[1] ?? 0);
  return n >= 5 ? 5 : n >= 2 ? 2 : 0;
}
