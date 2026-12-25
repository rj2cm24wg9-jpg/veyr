/** Hover tooltip and spoken name for one earth-grid cell.
 *  Depth is stored in half-metre layers, so the player sees metres. */
export function earthworksCellTitle(cell: {
  x: number;
  z: number;
  depth: number;
}): string {
  return `Cell ${cell.x}, ${cell.z}, depth ${cell.depth / 2} m`;
}
