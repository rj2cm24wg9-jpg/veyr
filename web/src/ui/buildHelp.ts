/** Build-picker hint for pieces the player has not discovered yet ("" when all are known). */
export function undiscoveredLabel(total: number, known: number): string {
  const left = total - known;
  if (left <= 0) return "";
  return `${left} more piece${left === 1 ? "" : "s"} to discover: carry new materials to see them.`;
}
