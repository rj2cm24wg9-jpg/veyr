/** The buttons bound to strike, block and dodge while playing. */
export type PadGuideButtons = {
  attack: string;
  block: string;
  dodge: string;
};

/** Prompts the attack button keeps going. The same list as padPlay.isWork. */
const WORK = /^(Gather|Mine|Excavate|Chop|Cut|Dig|Quarry|Harvest|Dress|Pick|Skin|Collect|Break)\b/;

/**
 * One line for the play controls while a controller is in use.
 * Names are the buttons those actions are on now.
 * Block is held. Attack is a strike, unless that button is keeping a
 * work prompt going and the player is not in a fight — then it is a hold,
 * same as play. Menus use A to confirm and B to leave. This line is the
 * play screen, where those buttons are target lock and dodge.
 */
export function padGuideLine(buttons: PadGuideButtons, prompt: string, combat: boolean): string {
  const word = !combat && WORK.test(prompt) ? prompt.trim().split(/\s+/)[0]?.toLowerCase() ?? "" : "";
  const strike = word ? `${buttons.attack} hold to ${word}` : `${buttons.attack} attack`;
  return `${strike}, ${buttons.block} hold to block, ${buttons.dodge} dodge`;
}
