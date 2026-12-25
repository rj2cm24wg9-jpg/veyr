/** Names of the five corner HUD icon buttons. Hover and the accessible name are this one string. */
const HUD_ICON_LABEL = {
  map: "Open map",
  journal: "Journal",
  crafting: "Crafting",
  bag: "Bag",
  menu: "Menu",
} as const;

export type HudIconId = keyof typeof HUD_ICON_LABEL;

/** Tooltip and accessible name for one HUD icon button. They are the same words, so they cannot drift. */
export function hudIconLabel(id: HudIconId): { title: string; "aria-label": string } {
  const label = HUD_ICON_LABEL[id];
  return { title: label, "aria-label": label };
}
