/**
 * Hover name for the king's weapon drawing.
 *
 * Crownbreaker is a group inside ItemIcon. That svg is already
 * aria-hidden, and it is not in this file, so this group is not a
 * decorative svg that can take focus. The bag, hotbar, gear slot and
 * reward card already say the weapon, so this string is the drawing's
 * title element only and must not also be an aria-label.
 */
const NAME = {
  crownbreaker: "Crownbreaker Axe",
} as const;

export type KingArmsIcon = keyof typeof NAME;

export function kingArmsIconLabel(icon: KingArmsIcon): string {
  return NAME[icon];
}
