/**
 * Visible HUD helper for stone block counts, wire-ready.
 */

/**
 * Return a human-readable label for the given number of stone blocks.
 * The value is floored before formatting.
 */
export function stoneLabel(blocks: number): string {
  const floored = Math.floor(blocks);

  if (floored <= 0) {
    return "No stone";
  }

  if (floored === 1) {
    return "1 block of stone";
  }

  return `${floored} blocks of stone`;
}
