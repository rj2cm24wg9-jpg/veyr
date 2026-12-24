/**
 * Where the chase camera may stand in a cave. The rock there slopes down to the floor on every side, so it is the roof
 * over the line of sight that decides, not the roof over the player: the camera sinks under low rock, and comes in
 * where even that will not do. Heights are world heights; `roof` is at or below `floor` in solid rock.
 */
export type CaveRock = { floor: (x: number, z: number) => number; roof: (x: number, z: number) => number };
export type Eye = { x: number; y: number; z: number };

/** Kept between the lens and the roof, and between lens and floor. */
export const ROOF_GAP = 0.3, FLOOR_GAP = 0.45;
const STEP = 0.25;
/** Half the width the lens sees through, and the spacing of the roof heights kept for it. */
const LENS = 0.35, CELL = 0.5;

/**
 * The lowest the roof comes within a lens's width of a point: walls are steep, so the rock beside the camera can be well
 * under the rock above it. Heights are worked out where the camera first goes and kept, so it costs next to nothing.
 */
export function lowRoof(roof: CaveRock["roof"], b: { minX: number; maxX: number; minZ: number; maxZ: number }): CaveRock["roof"] {
  const x0 = b.minX - 3, z0 = b.minZ - 3, nx = Math.ceil((b.maxX - b.minX + 6) / CELL) + 1, nz = Math.ceil((b.maxZ - b.minZ + 6) / CELL) + 1;
  const kept = new Float32Array(nx * nz).fill(NaN);
  const at = (i: number, j: number) => {
    const k = j * nx + i;
    if (Number.isNaN(kept[k])) {
      const x = x0 + i * CELL, z = z0 + j * CELL;
      kept[k] = Math.min(roof(x, z), roof(x - LENS, z), roof(x + LENS, z), roof(x, z - LENS), roof(x, z + LENS));
    }
    return kept[k];
  };
  return (x, z) => {
    const fx = Math.max(0, Math.min(nx - 1.001, (x - x0) / CELL)), fz = Math.max(0, Math.min(nz - 1.001, (z - z0) / CELL));
    const i = Math.floor(fx), j = Math.floor(fz), u = fx - i, v = fz - j;
    return (at(i, j) * (1 - u) + at(i + 1, j) * u) * (1 - v) + (at(i, j + 1) * (1 - u) + at(i + 1, j + 1) * u) * v;
  };
}

/** Moves `eye`, wanted at that point, to the furthest place on its way out from `head` that still sees the head clear of rock. */
export function clearView(head: Readonly<Eye>, eye: Eye, rock: CaveRock): Eye {
  const dx = eye.x - head.x, dy = eye.y - head.y, dz = eye.z - head.z, far = Math.hypot(dx, dz);
  if (far < 1e-3) return eye;
  let slope = dy / far;
  /** the steepest rise that clears the roof `s` metres out, or null where the camera would be on the floor or in the wall */
  const at = (s: number) => {
    const x = head.x + dx * s / far, z = head.z + dz * s / far;
    const rise = Math.min(slope, (rock.roof(x, z) - ROOF_GAP - head.y) / s);
    return head.y + rise * s < rock.floor(x, z) + FLOOR_GAP ? null : rise;
  };
  let reach = 0;
  for (let s = Math.min(STEP, far); ; s = Math.min(far, s + STEP)) {
    const rise = at(s);
    if (rise === null) {
      // settle between the last clear step and this one, so the camera glides along a wall instead of ticking
      let lo = reach, hi = s;
      for (let i = 0; i < 4; i++) {
        const mid = (lo + hi) / 2, r = at(mid);
        if (r === null) hi = mid; else { lo = mid; slope = r; }
      }
      reach = lo;
      break;
    }
    slope = rise;
    reach = s;
    if (s >= far) break;
  }
  eye.x = head.x + dx * reach / far;
  eye.y = head.y + slope * reach;
  eye.z = head.z + dz * reach / far;
  return eye;
}
