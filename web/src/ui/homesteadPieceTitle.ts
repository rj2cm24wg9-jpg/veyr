import { pieceLabel } from "./buildHelp.ts";

/** Hover text for a building-piece button. The face shows only the
 *  piece name, and the cost row shows only the selected piece, so the
 *  materials were only in the accessible name. The title uses those
 *  same words. */
export function homesteadPieceTitle(
  name: string,
  cost: readonly (readonly [string, number])[],
  nameOf: (id: string) => string | undefined,
): string {
  return pieceLabel(name, cost, nameOf);
}
