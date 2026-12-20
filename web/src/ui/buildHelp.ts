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

/** Settlement line label: met/unmet next-tier needs are otherwise colour-only (is-met class). */
export function settlementLabel(name: string, nextName: string | null, needs: readonly { label: string; have: number; need: number }[]): string {
  if (!nextName) return `${name}.`;
  const parts = needs.map((n) => `${n.label} ${Math.min(n.have, n.need)}/${n.need}, ${n.have >= n.need ? "met" : "not met yet"}`);
  return `${name}. Next: ${nextName}. ${parts.join(". ")}.`;
}

/** Header count/limit label: the bare "12 / 40" never says what is being counted. */
export function capacityLabel(count: number, limit: number, unit: string): string {
  return `${count} of ${limit} ${unit}${count >= limit ? ", full" : ""}`;
}

/** Build pricing chip label: shortfall is otherwise colour-only (is-invalid class). */
export function costLabel(name: string, n: number, have: number, removing: boolean): string {
  if (removing) return `Salvage returns ${n} ${name}`;
  return `${name} ${have} of ${n} needed, ${have >= n ? "enough" : "not enough"}`;
}
