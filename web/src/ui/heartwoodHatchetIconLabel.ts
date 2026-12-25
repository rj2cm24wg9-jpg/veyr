/**
 * Hover name for the Heartwood Hatchet drawing.
 *
 * The hatchet is a group inside ItemIcon. That svg is already
 * aria-hidden, and it is not in this file, so this group is not a
 * decorative svg that can take focus. The bag, hotbar and smith's list
 * already say the weapon, so this string is the drawing's title element
 * only and must not also be an aria-label.
 */
const NAME = {
  hatchet: "Heartwood Hatchet",
} as const;

export type HeartwoodHatchetIcon = keyof typeof NAME;

export function heartwoodHatchetIconLabel(icon: HeartwoodHatchetIcon): string {
  return NAME[icon];
}
