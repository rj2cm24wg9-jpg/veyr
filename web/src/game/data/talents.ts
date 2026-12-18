/**
 * Talents: one point per level after the first up to 25, then one every two levels to 61 and one every four to
 * 100, spent in four small trees. There are more
 * ranks than points, so a character is a choice. A realm that knows vm_talent owns the book (PROG-01: the ranks
 * are spent and checked there); on an older realm it stays with the codex on this device, as before. The effects
 * are applied by the client.
 */

export type Tree = "might" | "guard" | "ember" | "way";
export type Talent = { id: string; tree: Tree; name: string; max: number; text: (rank: number) => string };

export const TREES: Record<Tree, { name: string; sub: string }> = {
  might: { name: "Might", sub: "Hit harder, finish faster" },
  guard: { name: "Guard", sub: "Stand where others fall" },
  ember: { name: "Ember", sub: "The breath that burns" },
  way: { name: "Wayfarer", sub: "Lungs, legs and luck" },
};

const pct = (n: number) => Math.round(n * 100) + "%";

export const TALENTS: Talent[] = [
  { id: "edge", tree: "might", name: "Keen Edge", max: 3, text: (r) => `Weapon blows deal ${pct(0.05 * r)} more damage.` },
  { id: "eye", tree: "might", name: "Killing Eye", max: 3, text: (r) => `${pct(0.05 * r)} more chance of a critical blow.` },
  { id: "exec", tree: "might", name: "Executioner", max: 3, text: (r) => `Blows on reeling foes and backstabs deal ${pct(0.15 * r)} more.` },
  { id: "hardy", tree: "guard", name: "Hardy", max: 3, text: (r) => `${12 * r} more health.` },
  { id: "bulwark", tree: "guard", name: "Bulwark", max: 3, text: (r) => `Blocking costs ${pct(0.15 * r)} less stamina.` },
  { id: "riposte", tree: "guard", name: "Riposte", max: 3, text: (r) => `After a parry your next blow deals ${pct(0.4 * r)} more.` },
  { id: "kindle", tree: "ember", name: "Kindling", max: 3, text: (r) => `Ember burns ${pct(0.2 * r)} hotter.` },
  { id: "breath", tree: "ember", name: "Deep Breath", max: 3, text: (r) => `${8 * r} more breath for Ember.` },
  { id: "wild", tree: "ember", name: "Wildfire", max: 3, text: (r) => `Ember bursts, scorching foes within ${(1.2 * r).toFixed(1)} m for half damage.` },
  { id: "fleet", tree: "way", name: "Fleet", max: 3, text: (r) => `${10 * r} more stamina, and it returns ${pct(0.08 * r)} faster.` },
  { id: "feet", tree: "way", name: "Light Feet", max: 3, text: (r) => `Rolling costs ${pct(0.15 * r)} less stamina.` },
  { id: "wind", tree: "way", name: "Second Wind", max: 3, text: (r) => `Each kill restores ${4 * r} health.` },
  // PROG-02: the deep ranks, for the levels past 25. Five ranks each, so the long road still asks for a choice.
  { id: "heft", tree: "might", name: "Heavy Hand", max: 5, text: (r) => `Heavy blows deal ${pct(0.06 * r)} more damage.` },
  { id: "stone", tree: "guard", name: "Stonehide", max: 5, text: (r) => `Blows that reach you deal ${pct(0.03 * r)} less.` },
  { id: "heart", tree: "ember", name: "Ember Heart", max: 5, text: (r) => `${6 * r} more health, and Ember burns ${pct(0.05 * r)} hotter.` },
  { id: "delve", tree: "way", name: "Delver", max: 5, text: (r) => `In caves and halls your blows deal ${pct(0.04 * r)} more and blows taken ${pct(0.02 * r)} less.` },
];

export type TalentBook = Record<string, number>;

/**
 * The last level that brings a point at every level. PROG-02: past it a point comes every TALENT_MID.every levels up
 * to TALENT_MID.to, then every TALENT_LATE.every levels up to TALENT_LATE.to (the level cap). There stay more ranks
 * than points at every level, so a book is a choice. Seeded into vm_config 'talents' with the list, so the realm
 * counts points the same way (vm_talent_points).
 */
export const TALENT_LEVEL_CAP = 25;
export const TALENT_MID = { to: 61, every: 2 } as const;
export const TALENT_LATE = { to: 100, every: 4 } as const;
export const talentPoints = (level: number) => {
  const l = Math.floor(level);
  const early = Math.max(0, Math.min(l, TALENT_LEVEL_CAP) - 1);
  const mid = Math.max(0, Math.floor((Math.min(l, TALENT_MID.to) - TALENT_LEVEL_CAP) / TALENT_MID.every));
  const late = Math.max(0, Math.floor((Math.min(l, TALENT_LATE.to) - TALENT_MID.to) / TALENT_LATE.every));
  return early + mid + late;
};
export const talentSpent = (t: TalentBook) => TALENTS.reduce((n, d) => n + Math.min(d.max, Math.max(0, t[d.id] ?? 0)), 0);
export const talentFree = (level: number, t: TalentBook) => Math.max(0, talentPoints(level) - talentSpent(t));

/** Spend one point; returns the same book if it cannot be spent. */
export function learnTalent(t: TalentBook, id: string, level: number): TalentBook {
  const d = TALENTS.find((x) => x.id === id);
  if (!d || talentFree(level, t) <= 0 || (t[id] ?? 0) >= d.max) return t;
  return { ...t, [id]: (t[id] ?? 0) + 1 };
}

/** A book that never holds more ranks than the level allows (a tampered or stale record). */
export function cleanTalents(t: TalentBook | undefined, level: number): TalentBook {
  const out: TalentBook = {};
  let left = talentPoints(level);
  for (const d of TALENTS) {
    const r = Math.min(d.max, Math.max(0, Math.floor(t?.[d.id] ?? 0)), left);
    if (r > 0) out[d.id] = r;
    left -= r;
  }
  return out;
}

export const BASE_CRIT = 0.05;
export const CRIT_MUL = 1.75;

export function talentMods(t: TalentBook) {
  const r = (id: string) => t[id] ?? 0;
  return {
    /** heavy blows only (Heavy Hand) */
    heavy: 1 + 0.06 * r("heft"),
    /** every blow taken (Stonehide) */
    taken: 1 - 0.03 * r("stone"),
    /** in indoor zones: blows dealt and taken (Delver) */
    deepDmg: 1 + 0.04 * r("delve"),
    deepTaken: 1 - 0.02 * r("delve"),
    dmg: 1 + 0.05 * r("edge"),
    crit: BASE_CRIT + 0.05 * r("eye"),
    opening: 1 + 0.15 * r("exec"),
    hp: 12 * r("hardy") + 6 * r("heart"),
    blockCost: 1 - 0.15 * r("bulwark"),
    riposte: 0.4 * r("riposte"),
    ember: (1 + 0.2 * r("kindle")) * (1 + 0.05 * r("heart")),
    mana: 8 * r("breath"),
    wildfire: 1.2 * r("wild"),
    stam: 10 * r("fleet"),
    stamRegen: 1 + 0.08 * r("fleet"),
    rollCost: 1 - 0.15 * r("feet"),
    killHeal: 4 * r("wind"),
  };
}
