/**
 * PROG-02: the road between bosses. Each stage opens when its boss falls (for this character, in any world: the realm
 * reads vm_grants), and what it opens is read from the data it gates, never listed twice:
 *   ores     ORES[*].boss           data/mining.ts (the realm refuses a dormant seam: vm_mine_defs.boss)
 *   recipes  RecipeDef.boss         data/items.ts  (the realm refuses the craft: vm_recipes.boss)
 * so a new ore or recipe joins a stage by naming its boss. The stage text is what the journal shows as the next goal.
 *
 * The pick ladder is the spine: each stage's best ore needs a pick that only that stage's boss lets you make or win.
 *   I    start        stone, copper, tin, coal, amethyst      Stone / Copper / Bronze Pick (tier 2-3)
 *   II   Cookie       iron, silver                            Cookie's Pickaxe, Iron Pick (tier 4)
 *   III  Boe          gold, emberstone, black iron, sapphire, mirecrystal   Iron Pick for gold (4), Fangbreaker / Black Iron Pick (6)
 *   IV   Finlay       ruby, grave iron                        Marchwarden Pick (7)
 *   V    Grave King   lanternglass, then veyrite              Soulbreaker (8), Lanternglass Pick (9)
 * Bram is optional and gates nothing: his heartwood is a side road, never a wall.
 */
import { BOSSES } from "./bosses.ts";
import { BASE_RECIPES, PLAY_ITEMS, RECIPES, type RecipeDef } from "./items.ts";
import { ORES, type Ore } from "./mining.ts";

export type StageDef = {
  n: number;
  /** the boss whose fall opens it (null: open from the start) */
  boss: string | null;
  name: string;
  /** what to go and do while in this stage */
  goal: string;
};

export const STAGES: readonly StageDef[] = [
  { n: 1, boss: null, name: "Hearthfen Wilds", goal: "Mine copper, tin and coal near Hearthfen and in the Lanternvein's mouth. Make a copper or bronze pick and bronze or leather armour, then face Cookie in the castle." },
  { n: 2, boss: "cookie", name: "The Seal Broken", goal: "Iron and silver have woken. Make an Iron Pick, iron or silver armour and steel. Seek the deeper galleries, then hunt Boe in the kennels." },
  { n: 3, boss: "boe", name: "The Hot Rock", goal: "Gold, emberstone, black iron, sapphire and mirecrystal have woken. An iron pick breaks gold; the rest want the Fangbreaker or a Black Iron Pick. Forge embersteel, then go for Finlay." },
  { n: 4, boss: "finlay", name: "The Captain's Pattern", goal: "Ruby and grave iron have woken. Forge the Marchwarden Pick and grave iron gear before the Wasteland and its king." },
  { n: 5, boss: "grave_king", name: "Under the Throne", goal: "Lanternglass glows in the Dangerous Depths and the Waste for the Soulbreaker. From it, a Lanternglass Pick: the only pick that breaks the veyrite at the very bottom of the Lanternvein." },
];

/** The stage a character stands in, given which bosses it has beaten. */
export function stageOf(beaten: (boss: string) => boolean): StageDef {
  let at = STAGES[0];
  for (const s of STAGES) if (!s.boss || beaten(s.boss)) at = s; else break;
  return at;
}

/** The stage a boss opens (stage 1 for no boss or a boss that gates nothing). */
export const stageOfBoss = (boss: string | null | undefined): StageDef => STAGES.find((s) => s.boss === boss) ?? STAGES[0];

export const oresOf = (stage: StageDef): Ore[] =>
  (Object.keys(ORES) as Ore[]).filter((o) => stageOfBoss((ORES[o] as { boss?: string }).boss).n === stage.n);

export const recipesOf = (stage: StageDef): RecipeDef<string>[] =>
  [...RECIPES, ...BASE_RECIPES].filter((r) => stageOfBoss(r.boss).n === stage.n);

/** "Defeat Boe first" for a recipe or ore this character has not earned yet; null when open. */
export function bossLock(boss: string | null | undefined, beaten: (boss: string) => boolean): string | null {
  if (!boss || beaten(boss)) return null;
  return `Defeat ${BOSSES[boss]?.name.split(",")[0] ?? boss} first`;
}

/** What a stage opens, as one line for the journal ("Woken: Iron, Silver · New forge-work: Iron Pick, ..."). */
export function stageSummary(stage: StageDef): string {
  const ores = oresOf(stage).map((o) => PLAY_ITEMS[ORES[o].item]?.name ?? o);
  const made = [...new Set(recipesOf(stage).map((r) => r.name))];
  return [ores.length ? `Woken: ${ores.join(", ")}` : "", made.length ? `Forge-work: ${made.slice(0, 6).join(", ")}${made.length > 6 ? ` and ${made.length - 6} more` : ""}` : ""]
    .filter(Boolean).join(" · ");
}
