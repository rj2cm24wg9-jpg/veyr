/** Buttons as the player has them bound. The defaults are RT, X, D-pad down and D-pad up. */
export type MealPadButtons = {
  attack: string;
  interact: string;
  craft: string;
  bag: string;
};

/**
 * One line for the controller, for the supper step on screen.
 * The card is only shown in play, so this names the play binding for that step.
 * B dodges in play. A menu's Back belongs to the menu, after this card has gone, so it is not named here.
 * Hold attack repeats a Gather or Chop prompt while not in a fight (input/padPlay.ts). Stirring the fire is not that.
 */
export function mealPadGuide(stage: string, b: MealPadButtons): string {
  switch (stage) {
    case "meat":
      return `${b.attack} strikes · ${b.interact} skins`;
    case "wood":
      return `${b.interact} gathers · hold ${b.attack}`;
    case "light":
      return `${b.interact} stirs the fire`;
    case "cook":
      return `${b.craft} opens crafting`;
    case "eat":
      return `${b.bag} opens the bag`;
    default:
      return "";
  }
}
