import type { Platform } from "../input/platform";

/**
 * One line on the open journal while an Xbox controller is in use.
 * The journal is a menu. LB and RB cycle its section tabs, the left
 * stick or the D-pad moves the highlight, A clicks that control, and
 * B presses Close. Those are the menu buttons, not rebound play actions.
 * Empty off Xbox, or when a controller is not what the player is using,
 * so a phone or a computer never sees button names.
 */
export function journalPadGuide(platform: Platform | null, pad: boolean): string {
  if (platform !== "xbox" || pad !== true) return "";
  return "LB and RB move between sections. Left stick or D-pad moves. A selects. B closes.";
}
