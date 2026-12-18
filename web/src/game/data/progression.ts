/**
 * Experience, levels and what a level gives you. Shared with the server: the server owns a
 * character's experience and computes the level from LEVEL_XP (seeded into vm_config).
 */

export const LEVEL_CAP = 100;

/** Experience to reach level 100 from nothing (Master Expanded roadmap, 100-level progression). */
export const TOTAL_XP = 1_261_330;

/** Experience needed to go from level L to L+1, for L = 1..24. These are the live game's steps and never change. */
const STEP_25 = [100, 160, 230, 310, 400, 500, 610, 730, 860, 1000, 1150, 1310, 1480, 1660, 1850, 2050, 2260, 2480, 2710, 2950, 3200, 3460, 3730, 4010];

/**
 * Steps for L = 25..99. The step keeps growing as it did at level 24 (about 290 more each level, the growth itself
 * creeping up), rounded to tens, and the last step takes up what is left so the whole road is exactly TOTAL_XP.
 * PROG-01: the roadmap's own 100-row table (expanded roadmap file, section 2.2) was not in the repository when this
 * was written; this curve keeps its two fixed points (levels 1-25 verbatim, 1,261,330 in all). If the table is
 * added, replace this function's output with its rows: nothing else reads the shape.
 */
function lateSteps(): number[] {
  const out: number[] = [];
  const last = STEP_25[STEP_25.length - 1];
  for (let k = 1; k <= LEVEL_CAP - 1 - STEP_25.length; k++) out.push(Math.round((last + 290 * k + (1.35 * k * (k - 1)) / 2) / 10) * 10);
  const sum = (a: number[]) => a.reduce((n, v) => n + v, 0);
  out[out.length - 1] += TOTAL_XP - sum(STEP_25) - sum(out);
  return out;
}

const STEP = [...STEP_25, ...lateSteps()];

/** Total experience at the start of each level: LEVEL_XP[L - 1] for level L. */
export const LEVEL_XP: number[] = (() => {
  const out = [0];
  for (const s of STEP) out.push(out[out.length - 1] + s);
  return out;
})();

export function levelOf(xp: number): number {
  let l = 1;
  while (l < LEVEL_CAP && xp >= LEVEL_XP[l]) l++;
  return l;
}

/** Progress inside the current level, 0..1 (1 at the cap). */
export function levelProgress(xp: number): number {
  const l = levelOf(xp);
  if (l >= LEVEL_CAP) return 1;
  return (xp - LEVEL_XP[l - 1]) / (LEVEL_XP[l] - LEVEL_XP[l - 1]);
}

/** What a level is worth. The server uses the same health formula. */
export function statsFor(level: number) {
  const l = Math.max(1, Math.min(LEVEL_CAP, level));
  return {
    maxHp: 100 + 9 * (l - 1),
    maxStam: 100 + 3 * (l - 1),
    /** multiplies weapon damage */
    power: 1 + 0.03 * (l - 1),
    /** extra breath for Ember, once learned */
    mana: 30 + 2 * (l - 1),
  };
}

/** Damage a hit loses to armour: defence / (defence + 60). Sixty defence halves a blow. */
export function armourCut(defence: number): number {
  return defence <= 0 ? 0 : defence / (defence + 60);
}

/** Experience for a kill, by foe kind. */
export const MOB_XP: Record<string, number> = {
  wolf: 12, goblin: 14, redcap: 45, soldier: 10, mouse: 4, horse: 35, deer: 5, rabbit: 0,
  bandit: 24, deserter: 46, hound: 22, boar: 26,
  blackwolf: 34, kennel_hound: 36, kennelmaster: 220, warlord: 120,
  drowned: 48, croc: 62, witch: 80,
  black_guard: 70, keep_knight: 110, crypt_dead: 60,
  skeleton: 72, zombie: 80, ghost: 96, necromancer: 150, undead_knight: 140, standard_bearer: 420, grave_confessor: 600,
  // PROG-02
  cave_spider: 160, spiderling: 30, deep_brood: 900, cave_bat: 110, ember_bat: 380, warg: 320, warg_alpha: 1100, rotwolf: 120, oozeling: 180,
};

/**
 * What opens at exactly this level, for the level-up banner: how many recipes unlock now, and the lands
 * whose suggested level this is. Recipes and lands are passed in so this file stays free of content imports.
 */
export function levelUnlocks(level: number, recipes: readonly { level?: number }[], lands: readonly { name: string; level: number }[]): { recipes: number; lands: string[] } {
  return {
    recipes: recipes.filter((r) => (r.level ?? 1) === level).length,
    lands: lands.filter((z) => z.level === level).map((z) => z.name),
  };
}

/** The level-up banner's second line: new stats first, then what this level opens, shortest first. */
export function levelUpLine(hp: number, stam: number, talent: boolean, opens: { recipes: number; lands: string[] }): string {
  const bits = [`Health ${hp} · Stamina ${stam}`];
  if (talent) bits.push("A talent point to spend in the journal");
  if (opens.recipes > 0) bits.push(opens.recipes === 1 ? "A new recipe to craft" : `${opens.recipes} new recipes to craft`);
  for (const name of opens.lands) bits.push(`${name} is within reach`);
  return bits.join(" · ");
}
