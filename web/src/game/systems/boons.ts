/**
 * SURV-01: meal boons. A cooked dish does more than fill the stomach: each kind leaves a short, modest benefit
 * that suits a different trip (a long road, a hard fight, a slow recovery). One boon at a time: the latest
 * meal's replaces the last. It counts down only in play and is kept with the character (codex `mb`), like the
 * hunger meter. Plain staples (bread, a roast, flatbread) fill you and heal, and carry no boon.
 */
export type BoonEffects = {
  /** stamina recovery multiplier */
  stamRegen: number;
  /** out-of-combat health recovery multiplier */
  hpRegen: number;
  /** multiplier on damage taken */
  guard: number;
  /** multiplier on how fast hunger drains */
  drain: number;
};
export type Boon = { id: string; name: string; text: string; mins: number } & Partial<BoonEffects>;

export const BOONS: Readonly<Record<string, Boon>> = {
  hearty: { id: "hearty", name: "Hearty", text: "Stamina recovers a quarter faster.", mins: 10, stamRegen: 1.25 },
  mending: { id: "mending", name: "Mending", text: "Wounds close half again as fast out of a fight.", mins: 10, hpRegen: 1.5 },
  trail: { id: "trail", name: "Trail-ready", text: "Hunger drains a third slower on the road.", mins: 15, drain: 0.66 },
  stout: { id: "stout", name: "Stout", text: "Blows land a little softer: 8% less damage taken.", mins: 10, guard: 0.92 },
  hearthkept: { id: "hearthkept", name: "Hearthkept", text: "Faster stamina and healing, and 8% less damage taken.", mins: 15, stamRegen: 1.15, hpRegen: 1.25, guard: 0.92 },
};

/** Which dish leaves which boon. */
export const MEAL_BOONS: Readonly<Record<string, string>> = {
  cons_stew: "hearty",
  cons_boar_roast: "hearty",
  cons_home_spit_haunch: "hearty",
  cons_bone_broth: "mending",
  cons_marrow_pie: "mending",
  cons_meat_skewer: "trail",
  cons_jerky: "trail",
  cons_home_miner_pie: "stout",
  cons_home_hearth_feast: "hearthkept",
};

export const boonOfFood = (id: string): Boon | null => (Object.hasOwn(MEAL_BOONS, id) ? BOONS[MEAL_BOONS[id]] : null);

/** A running boon: which, and play-seconds left. */
export type BoonState = { id: string; left: number } | null;

/** The boon to keep from a save: a known boon with time left, else none. */
export function readBoon(saved: unknown): BoonState {
  if (!saved || typeof saved !== "object") return null;
  const { id, left } = saved as { id?: unknown; left?: unknown };
  if (typeof id !== "string" || !Object.hasOwn(BOONS, id) || typeof left !== "number" || !Number.isFinite(left) || left <= 0) return null;
  return { id, left: Math.min(left, BOONS[id].mins * 60) };
}

/** Eating `foodId`: its boon starts afresh, replacing any other; food without one leaves the running boon alone. */
export function eatBoon(state: BoonState, foodId: string): BoonState {
  const b = boonOfFood(foodId);
  return b ? { id: b.id, left: b.mins * 60 } : state;
}

/** The boon after `dt` seconds of play. */
export function tickBoon(state: BoonState, dt: number): BoonState {
  if (!state || !(dt > 0)) return state;
  const left = state.left - dt;
  return left > 0 ? { id: state.id, left } : null;
}

const NONE: BoonEffects = { stamRegen: 1, hpRegen: 1, guard: 1, drain: 1 };
export function boonEffects(state: BoonState): BoonEffects {
  const b = state ? BOONS[state.id] : null;
  return b ? { ...NONE, ...Object.fromEntries(Object.entries(b).filter(([k]) => k in NONE)) } : NONE;
}
