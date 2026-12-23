export type Line = { name: string; n: number };
export type Seen = { building: boolean; count: number; busy: boolean; removing: boolean; piece: string; cost: readonly Line[] };

/** What a finished build or salvage took from the bag or put back, told from the builder before and after; "" when nothing was built. */
export function receiptLine(before: Seen, count: number): string {
  if (!before.building || count === before.count) return ""; // a homestead loading in is not a purchase
  const back = count < before.count;
  const lines = before.cost.filter((c) => c.n > 0).map((c) => `${back ? "+" : "−"}${c.n} ${c.name}`);
  return `${back ? "Salvaged" : `${before.piece} placed`}: ${lines.length ? lines.join(", ") : "nothing back"}`;
}

/** The builder as it stood when the piece was asked for: while the realm answers, the player may already aim at another one. */
export const heldWhileBusy = (held: Seen, now: Seen): Seen => (now.busy && now.count === held.count ? held : now);
