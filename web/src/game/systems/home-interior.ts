import { edgePiece, isWall, piecePoint, snapPiece, storageOf, type Homestead, type Piece } from "./homestead.ts";

/** The largest room, in 2 m cells, that still counts as indoors. */
export const ROOM_LIMIT = 36;

const cellOf = (p: Piece) => { const at = piecePoint(p); return snapPiece("floor", at.x, at.z, 0); };

/** What a room still lacks around a piece: a roof over every cell and a wall, window or doorway on every side. Null when it is indoors. */
export function roomIssue(plot: Homestead, piece: Piece): string | null {
  const roofs = new Set<string>(), walls = new Set<string>();
  for (const p of plot.pieces) {
    if (p.kind === "roof") roofs.add(`${p.i}:${p.j}`);
    else if (edgePiece(p.kind) && isWall(p.kind)) walls.add(`${p.turn % 2 ? "x" : "z"}:${p.i}:${p.j}`);
  }
  const start = cellOf(piece);
  if (!roofs.has(`${start.i}:${start.j}`)) return "a roof overhead";
  const seen = new Set([`${start.i}:${start.j}`]);
  const open = [[start.i, start.j]];
  for (let cell = open.pop(); cell; cell = open.pop()) {
    const [i, j] = cell;
    for (const [edge, ni, nj] of [[`x:${i}:${j}`, i - 1, j], [`x:${i + 1}:${j}`, i + 1, j], [`z:${i}:${j}`, i, j - 1], [`z:${i}:${j + 1}`, i, j + 1]] as const) {
      const next = `${ni}:${nj}`;
      if (walls.has(edge) || seen.has(next)) continue;
      if (!roofs.has(next) || seen.size >= ROOM_LIMIT) return "walls and a doorway all round";
      seen.add(next);
      open.push([ni, nj]);
    }
  }
  return null;
}

export const isNight = (hour: number) => hour > 18 || hour < 6;

/** The prompt for a bed or a chest says what will happen; everything else keeps its own label. */
export function interiorLabel(plot: Homestead, piece: Piece, key: string, hour: number, label: string): string {
  if (piece.kind === "bed") {
    if (!roomIssue(plot, piece)) return isNight(hour) ? "Sleep until morning" : "Rest in your own bed";
    return plot.bed === key ? "Your home bed · needs a room to sleep in" : "Set home respawn at this bedroll";
  }
  if (storageOf(piece.kind)) {
    const kinds = plot.chests[key]?.length ?? 0;
    return `${label} · ${kinds ? `${kinds}/${storageOf(piece.kind)} full` : "empty"}`;
  }
  return label;
}
