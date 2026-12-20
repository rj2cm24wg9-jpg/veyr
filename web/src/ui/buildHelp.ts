/** Build-picker hint for pieces the player has not discovered yet ("" when all are known). */
export function undiscoveredLabel(total: number, known: number): string {
  const left = total - known;
  if (left <= 0) return "";
  return `${left} more piece${left === 1 ? "" : "s"} to discover: carry new materials to see them.`;
}

/** Build-picker button label: piece name plus material cost (the cost row below only shows the selected piece). */
export function pieceLabel(name: string, cost: readonly (readonly [id: string, n: number])[], nameOf: (id: string) => string | undefined): string {
  return `${name}: ${cost.map(([id, n]) => `${n} ${nameOf(id) ?? id}`).join(", ")}`;
}
