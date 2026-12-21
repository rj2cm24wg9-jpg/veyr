/**
 * Visible HUD helper for enemy level labels, wire-ready.
 * Produces a human-readable string describing an enemy's level
 * relative to the player, with danger or weakness indicators.
 */

export function enemyLevelLabel(enemyLevel: number, playerLevel: number): string {
  const level = Math.max(1, enemyLevel);
  let label = `Level ${level} foe`;

  if (level >= playerLevel + 3) {
    label += " (dangerous)";
  } else if (level <= playerLevel - 3) {
    label += " (weak)";
  }

  return label;
}
