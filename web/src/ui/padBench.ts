// What the building, crafting and backpack panels add for a controller. The buttons themselves are read by
// input/padMenu.ts and input/padPlay.ts; this is only what those panels do with them and say about them.

/** Under the sight in first person, where there is no panel to read the buttons off. */
export const aimHint = (removing: boolean) => (removing ? "A salvage · X back to building" : "A place · Y rotate · X salvage");

/** Y on a recipe: one more, and round to one again after the most that can be made. */
export const nextQty = (n: number, max: number) => (n >= max ? 1 : n + 1);

export type HotbarMove = { type: "assign" | "clear"; slot: number };

/** Y on a backpack item: off its slot if it has one, else into the first free one. Null when the bar is full. */
export function padHotbarMove(slots: readonly { id: string }[], id: string): HotbarMove | null {
  const at = slots.findIndex((s) => s.id === id);
  if (at >= 0) return { type: "clear", slot: at };
  const free = slots.findIndex((s) => !s.id);
  return free >= 0 ? { type: "assign", slot: free } : null;
}

/** The first material a piece is short of, and where to get it: "" when it can be paid for. */
export function shortfall(cost: readonly { id: string; name: string; n: number; have: number }[], where: (id: string) => string | null): string {
  const short = cost.find((c) => c.have < c.n);
  if (!short) return "";
  const from = where(short.id);
  return `${short.n - short.have} more ${short.name}${from ? `: ${from}` : ""}`;
}
