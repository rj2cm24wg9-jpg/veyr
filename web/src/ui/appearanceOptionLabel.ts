/**
 * Hover title and accessible name for one character-creation option.
 * The button shows a short word or a colour chip. This names the group,
 * the option, and whether that option is the current choice.
 */
export function appearanceOptionLabel(group: string, option: string, selected: boolean): string {
  return `${group}: ${option}, ${selected ? "selected" : "not selected"}`;
}
