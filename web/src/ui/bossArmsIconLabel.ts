/**
 * Hover name for a boss weapon drawing.
 *
 * Flipper and Longsword are groups inside ItemIcon. That svg is already
 * aria-hidden, and it is not in this file, so these groups are not a
 * decorative svg that can take focus. The bag, hotbar, gear slot and
 * reward card already say the weapon, so this string is the drawing's
 * title element only and must not also be an aria-label.
 */
const NAME = {
  flipper: "Stevie's Flipper",
  longsword: "Finlay's Longsword",
} as const;

export type BossArmsIcon = keyof typeof NAME;

export function bossArmsIconLabel(icon: BossArmsIcon): string {
  return NAME[icon];
}
