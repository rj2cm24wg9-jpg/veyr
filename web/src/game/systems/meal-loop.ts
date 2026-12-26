/**
 * The first hot meal: a stick of wood, a cut of meat, the hunters' fire in the glade, then eat it. Pure rules; the
 * scene and the prompts are world/camp-meal.ts. It adds no quest, item or save field: it reads the bag and the meter.
 */
export type MealStage = "meat" | "wood" | "light" | "cook" | "eat" | "done";

export type MealFacts = {
  /** raw meat carried */
  meat: number;
  /** wood carried */
  wood: number;
  /** roasts carried */
  roast: number;
  /** the glade fire has been stirred up by this character */
  lit: boolean;
};

/** What to do next. A roast already in the bag goes straight to eating it; the wood is only asked for before the fire is up. */
export function mealStage(f: MealFacts): MealStage {
  if (f.roast > 0) return "eat";
  if (f.meat <= 0) return "meat";
  if (!f.lit) return f.wood > 0 ? "light" : "wood";
  return "cook";
}

/** Levels past this are not newcomers, and are not walked through supper. */
export const MEAL_LEVEL = 4;

/** Whether to start showing the card at all: after Tanic has seen the knife, and only once there is a reason to. */
export function mealBegins(f: { level: number; bellDone: boolean; hunger: number; meat: number; roast: number; near: boolean }): boolean {
  return f.bellDone && f.level <= MEAL_LEVEL && (f.meat > 0 || f.roast > 0 || f.hunger < 70 || f.near);
}

/**
 * A newcomer has one task at a time: supper is not put to them until a piece of armour is on. Past the newcomer levels,
 * or once the castle road has been walked, there is no armour step left to wait for.
 */
export const mealHeld = (f: { level: number; armoured: boolean; castleBegun: boolean }) => f.level <= MEAL_LEVEL && !f.armoured && !f.castleBegun;

export type MealLine = { title: string; sub: string };
export function mealLine(stage: MealStage, full = false): MealLine {
  // a roast is a healing item, and only four can be carried: the realm will not cook a fifth
  if (stage === "cook" && full) return { title: "Make room for the roast", sub: "You carry four healing items already. Use a bandage when you are hurt, then roast the meat." };
  switch (stage) {
    case "meat": return { title: "Catch your supper", sub: "A rabbit will do: they keep to the field edges. Walk, don't run." };
    case "wood": return { title: "Fetch a stick of wood", sub: "For the fire. Any fallen wood or tree will give it." };
    case "light": return { title: "Stir up the hunters' fire", sub: "In the glade north of Hearthfen. Keep your wood: the embers only need coaxing." };
    case "cook": return { title: "Roast the meat", sub: "At the glade fire, open crafting and make Roast Meat." };
    case "eat": return { title: "Eat while it's hot", sub: "Open your bag, choose Roast Meat and eat it." };
    case "done": return { title: "A hot meal", sub: "Fed well, you mend half again as fast. Keep a roast for the road." };
  }
}

/**
 * The first night by the fire: from the first hot meal until a night has passed, wolves will not strike a player inside
 * the firelight. Step out of it and they are as they ever were.
 */
export const FIRELIGHT = 8;
export type Vigil = { vigil?: boolean; dark?: boolean };
/** Over once evening or night has come and it is day again (`dark`: systems/first-dawn.ts nightfall). */
export const vigilStep = (v: Vigil, night: boolean): Vigil =>
  !v.vigil ? v : night ? (v.dark ? v : { vigil: true, dark: true }) : v.dark ? { vigil: false, dark: false } : v;
/** `away`: metres from the fire, or null in another zone. */
export const firelit = (v: Vigil, away: number | null) => !!v.vigil && away !== null && away < FIRELIGHT;
