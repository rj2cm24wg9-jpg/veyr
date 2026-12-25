/** Hover text and accessible name for moving one item into or out of a homestead chest.
 *  The row shows the item (and, in the chest, a count). The words say the action, and that the chest is busy. */
export function chestTransferTitle(
  move:
    | { action: "withdraw"; name: string; n: number; busy: boolean }
    | { action: "deposit"; name: string; busy: boolean },
): string {
  if (move.action === "withdraw") {
    const { name, n, busy } = move;
    return `Take ${name}, ${n} stored${busy ? ", busy" : ""}`;
  }
  const { name, busy } = move;
  return `Store ${name}${busy ? ", busy" : ""}`;
}
