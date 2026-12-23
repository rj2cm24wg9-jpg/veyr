/**
 * SURVIVAL-01: hunger. A bounded meter (0 to 100) that empties slowly while you play and fills when you eat.
 *
 * Pure rules only: the game loop (Game.ts) owns the number, keeps it per character in the codex (`hu`), and
 * eats through the existing inventory path (vm_use for meals, a take for raw food). Nothing here kills:
 * starving stops passive healing and slowly bleeds health down to a floor, never below it.
 */

export const HUNGER_MAX = 100;
/** A fresh character, or one with no saved meter, starts comfortably fed. */
export const HUNGER_START = 80;
/** Points lost per minute of play outside a fight (100 → 0 in about 40 minutes). */
export const HUNGER_DRAIN = 2.5;
/** A fight burns food faster. */
export const HUNGER_COMBAT = 1.6;
/** After a fall you wake at least this fed, so starving cannot spiral. */
export const HUNGER_RESPAWN = 50;
/** Starving bleeds health at this rate (hp per second)... */
export const STARVE_BLEED = 0.5;
/** ...but never below this share of max health. */
export const STARVE_FLOOR = 0.25;

export type HungerState = "well_fed" | "satisfied" | "hungry" | "starving";

/** Lower bounds of each state, best first. */
export const HUNGER_STATES: readonly { id: HungerState; name: string; from: number }[] = [
  { id: "well_fed", name: "Well fed", from: 75 },
  { id: "satisfied", name: "Satisfied", from: 40 },
  { id: "hungry", name: "Hungry", from: 15 },
  { id: "starving", name: "Starving", from: 0 },
];

export function clampHunger(v: unknown): number {
  const n = typeof v === "number" && Number.isFinite(v) ? v : HUNGER_START;
  return Math.min(HUNGER_MAX, Math.max(0, n));
}

export function hungerState(v: number): HungerState {
  const h = clampHunger(v);
  return (HUNGER_STATES.find((s) => h >= s.from) ?? HUNGER_STATES[HUNGER_STATES.length - 1]).id;
}

export const hungerName = (v: number) => HUNGER_STATES.find((s) => s.id === hungerState(v))!.name;

/** The meter after `dt` seconds of play. */
export function drainHunger(v: number, dt: number, inCombat = false): number {
  if (!(dt > 0)) return clampHunger(v);
  return clampHunger(clampHunger(v) - (HUNGER_DRAIN / 60) * dt * (inCombat ? HUNGER_COMBAT : 1));
}

/** What the meter does to the body: multipliers on passive regeneration, and a starving bleed. */
export type HungerEffects = { hpRegen: number; stamRegen: number; bleed: number };
const EFFECTS: Record<HungerState, HungerEffects> = {
  well_fed: { hpRegen: 1.5, stamRegen: 1.1, bleed: 0 },
  satisfied: { hpRegen: 1, stamRegen: 1, bleed: 0 },
  hungry: { hpRegen: 0.5, stamRegen: 0.85, bleed: 0 },
  starving: { hpRegen: 0, stamRegen: 0.7, bleed: STARVE_BLEED },
};
export const hungerEffects = (v: number): HungerEffects => EFFECTS[hungerState(v)];

/** Health after a starving bleed of `dt` seconds: it only ever falls to the floor, and never below what you had. */
export function starveHp(hp: number, maxHp: number, v: number, dt: number): number {
  const { bleed } = hungerEffects(v);
  if (!bleed || !(dt > 0) || hp <= 0) return hp;
  const floor = Math.ceil(maxHp * STARVE_FLOOR);
  if (hp <= floor) return hp;
  return Math.max(floor, hp - bleed * dt);
}

// ------------------------------------------------------------------ food

export type FoodKind = "raw" | "gathered" | "cooked" | "meal";
export type Food = { nourish: number; kind: FoodKind };

/**
 * Everything edible and how much it fills you. Cooked beats raw from the same ingredient, and meals
 * (several ingredients, or an advanced fire) beat a plain cook. Potions, salves and bandages are not food.
 */
export const FOODS: Readonly<Record<string, Food>> = {
  // raw: carried as materials, eaten as they are (single player; cook them for far more)
  mat_meat: { nourish: 6, kind: "raw" },
  mat_boar_haunch: { nourish: 8, kind: "raw" },
  // gathered
  mat_wheat: { nourish: 3, kind: "gathered" },
  // cooked over a fire
  cons_roast: { nourish: 28, kind: "cooked" },
  cons_bread: { nourish: 24, kind: "cooked" },
  cons_home_flatbread: { nourish: 18, kind: "cooked" },
  cons_home_preserve: { nourish: 30, kind: "cooked" },
  // meals
  cons_stew: { nourish: 45, kind: "meal" },
  cons_home_miner_pie: { nourish: 40, kind: "meal" },
  cons_home_spit_haunch: { nourish: 50, kind: "meal" },
  cons_boar_roast: { nourish: 55, kind: "meal" },
  cons_home_hearth_feast: { nourish: 80, kind: "meal" },
};

export const foodOf = (id: string): Food | null => (Object.hasOwn(FOODS, id) ? FOODS[id] : null);
export const isRawFood = (id: string) => { const f = foodOf(id); return !!f && (f.kind === "raw" || f.kind === "gathered"); };

export type EatPlan =
  | { ok: true; nourish: number; hunger: number }
  | { ok: false; reason: "not_food" | "full" };

/**
 * Whether eating `id` now does anything, and the meter after it. Food with a heal (a cooked dish) may still
 * be eaten for the heal when the meter is full; raw food only fills the meter.
 */
export function planEat(id: string, hunger: number, hurt: boolean, heals: boolean): EatPlan {
  const f = foodOf(id);
  if (!f) return { ok: false, reason: "not_food" };
  const h = clampHunger(hunger);
  if (h >= HUNGER_MAX - 0.5 && !(heals && hurt)) return { ok: false, reason: "full" };
  const after = clampHunger(h + f.nourish);
  return { ok: true, nourish: after - h, hunger: after };
}

/** The meter to keep: a saved one if valid, else a fresh start. */
export const readHunger = (saved: unknown) => clampHunger(saved);
