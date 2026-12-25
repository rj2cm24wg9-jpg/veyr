import type { Platform } from "../input/platform";

/**
 * How to leave the player-key code on a television.
 * The square is drawn for a phone camera. This screen has no scanner.
 * Close is the only control: A presses the focused button, and B
 * presses a button named Close. Empty unless the television layout is on.
 */
export function keyQrPadGuide(platform: Platform | null): string {
  if (platform !== "xbox") return "";
  return "Press A or B to close. A phone camera reads this code; the controller cannot scan it.";
}
