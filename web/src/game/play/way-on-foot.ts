import { wayHome } from "./village-dusk.ts";

interface Spot {
  x: number;
  z: number;
}

/**
 * The way on foot from one place to another, corner by corner round whatever stands between; where something stands on
 * the place itself (a barrel on somebody's own stop), to beside it. `resolve` is where the walls leave a person who would
 * stand at a point. Null when there is no way. For the named people, who walk straight at whatever they are sent to
 * (play/npcs.ts): their own rounds are laid out to suit that, and a call from across the village is not.
 */
export function wayOnFoot(from: Spot, to: Spot, resolve: (x: number, z: number) => Spot): Spot[] | null {
  const clear = (x: number, z: number) => {
    const s = resolve(x, z);
    return Math.hypot(s.x - x, s.z - z) < 0.02;
  };
  const beside = (p: Spot) => {
    let s = { x: p.x, z: p.z };
    for (let i = 0; i < 4 && !clear(s.x, s.z); i++) s = resolve(s.x, s.z);
    return s;
  };
  const a = beside(from), b = beside(to);
  // it looks for corners round the middle of the village: round the middle of this walk instead, wherever that is
  const x = (a.x + b.x) / 2, z = (a.z + b.z) / 2;
  // at a glance first; closer, for the gaps between hives and barrels, only when that shows none
  for (const cell of [4, 2]) {
    const way = wayHome({ x: a.x - x, z: a.z - z }, { x: b.x - x, z: b.z - z }, (px, pz) => clear(px + x, pz + z), cell);
    if (way) return way.map((p, i) => (i === way.length - 1 ? b : { x: p.x + x, z: p.z + z }));
  }
  return null;
}
