/**
 * Props for a crafting glyph. Each picture repeats a name the parent already
 * has, so the svg is decorative and must not grow a title or an accessible name:
 * anvil and guarded-tower sit beside the category or station name, plus and
 * minus sit in buttons named "One more" and "One fewer", and the check sits
 * in a mark named "enough".
 *
 * aria-hidden alone can leave an svg in the tab order. focusable is false too.
 */
const HIDDEN = { "aria-hidden": "true", focusable: "false" } as const;

export type CraftingIconName = "anvil" | "guarded-tower" | "plus" | "minus" | "check-mark";

export function craftingIconLabel(name: CraftingIconName): typeof HIDDEN {
  switch (name) {
    case "anvil":
    case "guarded-tower":
    case "plus":
    case "minus":
    case "check-mark":
      return HIDDEN;
  }
}
