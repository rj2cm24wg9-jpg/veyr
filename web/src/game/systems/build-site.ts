import { BUILD, piecePoint, type Piece } from "./homestead.ts";

type Ground = (x: number, z: number) => number;
type Vec3 = { x: number; y: number; z: number };

/** Points that must be free of trees, rocks and buildings before a piece can stand there. */
export function footprintPoints(piece: Piece): { x: number; z: number }[] {
  const at = piecePoint(piece);
  const def = BUILD[piece.kind];
  const yaw = piece.turn * Math.PI / 2, c = Math.cos(yaw), s = Math.sin(yaw);
  const local: [number, number][] = [[0, 0]];
  if (def.footprint === "floor") local.push([-0.7, -0.7], [0.7, -0.7], [-0.7, 0.7], [0.7, 0.7]);
  for (const [dx, dz, w, d] of def.collision ?? [])
    for (const k of [-0.8, -0.4, 0.4, 0.8]) local.push(w >= d ? [dx + k * w / 2, dz] : [dx, dz + k * d / 2]);
  return local.map(([dx, dz]) => ({ x: at.x + dx * c + dz * s, z: at.z - dx * s + dz * c }));
}

/** Where a sight line first meets the ground, within `far` metres; null when it only meets sky. */
export function groundAlongRay(from: Vec3, dir: Vec3, far: number, ground: Ground): Vec3 | null {
  const at = (t: number) => ({ x: from.x + dir.x * t, y: from.y + dir.y * t, z: from.z + dir.z * t });
  const above = (t: number) => { const p = at(t); return p.y - ground(p.x, p.z); };
  let lo = 0;
  for (let hi = 0.35; lo < far; hi += 0.35 + hi * 0.03) {
    const end = Math.min(hi, far);
    if (above(end) > 0) { lo = end; continue; }
    let under = end;
    for (let i = 0; i < 8; i++) {
      const mid = (lo + under) / 2;
      if (above(mid) > 0) lo = mid; else under = mid;
    }
    return at(under);
  }
  return null;
}

/** The quarter turn that puts a piece's front towards somebody looking along `yaw`. */
export const facingTurn = (yaw: number) => ((Math.round((yaw + Math.PI) / (Math.PI / 2)) % 4) + 4) % 4;
