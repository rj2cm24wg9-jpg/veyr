/**
 * Hover name for a home weapon drawing.
 *
 * Hearthforged, Riveted and Ember-Tip are groups inside ItemIcon. That svg
 * is already aria-hidden, and it is not in this file, so these groups are
 * not a decorative svg that can take focus. The bag, hotbar and craft list
 * already say the weapon, so this string is the drawing's title element
 * only and must not also be an aria-label.
 */
const NAME = {
  hearthforged: "Hearthforged Blade",
  riveted: "Riveted War Axe",
  ember: "Ember-Tip Spear",
} as const;

export type HomeArmsIcon = keyof typeof NAME;

export function homeArmsIconLabel(icon: HomeArmsIcon): string {
  return NAME[icon];
}
