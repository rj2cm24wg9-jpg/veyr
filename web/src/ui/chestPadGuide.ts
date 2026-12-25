/**
 * Controller line for an open chest.
 * That screen is a pad menu: the left stick or the D-pad moves the
 * highlight, A clicks it (take from the chest, or deposit from the bag),
 * and B presses Close. A keyboard or a touch player gets no line, so
 * their panel stays as it was. Build mode uses other buttons.
 */
export function chestPadGuide(pad: boolean): string {
  if (pad !== true) return "";
  return "Left stick or D-pad moves. A takes from the chest or deposits from the bag. B closes.";
}
