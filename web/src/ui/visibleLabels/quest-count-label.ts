/**
 * quest-count-label.ts
 * Visible HUD helper – wire-ready label for active quest count.
 */

/**
 * Return a human-readable label for the number of visible active quests.
 * The count is floored: values at or below 0 yield "No active quests".
 */
export function questCountLabel(count: number): string {
  const n = Math.floor(count);

  if (n <= 0) {
    return "No active quests";
  }

  if (n === 1) {
    return "1 active quest";
  }

  return `${n} active quests`;
}
