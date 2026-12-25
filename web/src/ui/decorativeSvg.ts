/**
 * Attributes for a decorative SVG in icons.tsx.
 *
 * IconDefs is a zero-size paint filter. ItemIcon and Glyph repeat a name
 * the parent already has: an aria-label on the control, or text beside the
 * picture. None of those three svgs is the control's only name.
 *
 * Do not spread this onto an icon that is the accessible name.
 */
export const DECORATIVE_SVG = {
  "aria-hidden": "true",
  focusable: "false",
} as const;
