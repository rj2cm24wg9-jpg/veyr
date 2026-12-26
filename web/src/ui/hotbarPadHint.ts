/**
 * One plain line for a controller on the hotbar.
 * Previous and next are the buttons bound to those steps. They only move
 * when more than one item is on the bar, or the single item is not selected
 * yet — one selected item would land on itself, and a consumable would be used.
 * Use is the button that uses a selected consumable, and only when no prompt
 * has that button and no menu has the controller.
 * Empty when neither claim is true. Button names are the caller's: nothing
 * here invents a label.
 */
export type HotbarPadHintInput = {
  /** Button bound to the previous hotbar item. */
  previous: string;
  /** Button bound to the next hotbar item. */
  next: string;
  /** Button that uses the selected consumable when nothing else wants it. */
  use: string;
  /** Filled slots. */
  filled: number;
  /** Selected index, or negative when none. */
  selected: number;
  /** Kind of the selected slot. Only a consumable is used from the bar. */
  kind: string;
  /** A world or notice prompt has the use button. */
  prompt: boolean;
  /** A menu has the controller, so the hotbar buttons do not run. */
  menu: boolean;
};

export function hotbarPadHint(input: HotbarPadHintInput): string {
  if (input.menu) return "";
  const filled = input.filled;
  const selected = input.selected;
  const finite = Number.isFinite(filled) && Number.isFinite(selected);
  const canSwitch = finite && (filled > 1 || (filled === 1 && selected < 0));
  const previous = input.previous.trim();
  const next = input.next.trim();
  const use = input.use.trim();
  const parts: string[] = [];
  if (canSwitch && previous && next && previous !== next) parts.push(`${previous} and ${next} switch items.`);
  else if (canSwitch && previous && !next) parts.push(`${previous} switches to the previous item.`);
  else if (canSwitch && next && !previous) parts.push(`${next} switches to the next item.`);
  const canUse = input.kind === "consumable" && finite && selected >= 0 && !input.prompt && use.length > 0;
  if (canUse) parts.push(`${use} uses this.`);
  return parts.join(" ");
}
