import { countLabel } from "./countLabel.ts";

/**
 * Hover title and accessible name for a crafting-book category filter.
 * The button shows the short label and a count. This names it as that
 * filter, says how many recipes it holds, and says when it is the one in use.
 */
export function craftFilterLabel(label: string, count: number, pressed: boolean): string {
  const name = `${label} filter, ${countLabel(count, "recipe")}`;
  return pressed ? `${name}, selected` : name;
}
