/** One line on the open Earthworks panel while a controller is in use.
 *  The panel is a menu: the D-pad or the left stick moves the highlight,
 *  A clicks that control, and B presses Close. A is not Apply on its own.
 *  Empty for keyboard, mouse, and touch. */
export function earthworksPadGuide(pad: boolean): string {
  if (pad !== true) return "";
  return "D-pad or left stick chooses, A selects, B goes back";
}
