/** Buttons as the player has them bound. The defaults are RT, X, D-pad down, Y and View. */
export type FirstLoopPadButtons = {
  attack: string;
  interact: string;
  craft: string;
  swap: string;
  gear: string;
};

/** The step on the objective card. `act` is the card's own button, when it has one. */
export type FirstLoopPadCard = {
  stage: string;
  title: string;
  act?: string;
  mark?: string | null;
};

/**
 * One line for the controller, for the step on the objective card.
 * The card is read in play, so this names the play binding for that step.
 * In play, A locks a foe and B dodges (pad.ts). A menu's Select and Back
 * belong to the menu, after this step has opened one, so they are left off.
 * Hold attack repeats a Gather, Mine or Skin prompt while not in a fight
 * (input/padPlay.ts). Leather is a stall or a wolf, so it is left off too.
 */
export function firstLoopPadGuide(card: FirstLoopPadCard, b: FirstLoopPadButtons): string {
  if (card.act === "craft") return `${b.craft} opens crafting`;
  if (card.act === "equip") return `${b.swap} switches weapon or tool`;
  if (card.act === "wear") return `${b.gear} opens equipment`;
  switch (card.stage) {
    case "read":
      return `${b.interact} reads the noticeboard`;
    case "speak":
    case "return":
      return `${b.interact} talks`;
    case "dress":
      return `${b.interact} skins · hold ${b.attack}`;
    case "gather":
      if (card.mark === "corrin") return "";
      if (card.mark === "mat_copper" || card.title.startsWith("Mine")) return `${b.interact} mines · hold ${b.attack}`;
      if (card.title.startsWith("Make")) return `${b.craft} opens crafting`;
      if (card.title.startsWith("Gather")) return `${b.interact} gathers · hold ${b.attack}`;
      return "";
    case "hunt":
    case "fight":
    case "horse":
      return `${b.attack} strikes`;
    case "weight":
      return `${b.interact} heaves the weight`;
    case "road":
      return card.title.startsWith("Sleep") ? `${b.interact} rests` : "";
    default:
      return "";
  }
}
