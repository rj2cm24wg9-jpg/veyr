/** Plain line for moving through the keyboard bindings list with a controller. */
export const BINDINGS_PAD_GUIDE = "D-pad moves, A chooses, B goes back.";

/**
 * That line while a controller is what the player is using.
 * Keyboard and touch already have the instructions above, so they stay "".
 * Only a strict true counts: a missing reading is not a controller.
 */
export function bindingsPadGuide(pad: boolean): string {
  return pad === true ? BINDINGS_PAD_GUIDE : "";
}
