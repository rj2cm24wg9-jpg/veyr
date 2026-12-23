/**
 * The way in to a watchfire: a coarse grid of the ground round it and, for wherever the defender stands, how many steps
 * every open cell is from them. Raiders whose straight line is barred by a wall, a tree or a house follow it round.
 */
const CELL = 0.5;
const SPAN = 24;
const SIDE = (SPAN * 2) / CELL + 1;

export type RouteGrid = { x0: number; z0: number; shut: Uint8Array };
export type RouteField = { grid: RouteGrid; steps: Int16Array };

/** `open` answers whether a raider's body fits at a point. Cells sit on whole and half metres, so a doorway has one on its middle. */
export function routeGrid(x: number, z: number, open: (x: number, z: number) => boolean): RouteGrid {
  const snap = (v: number) => Math.round(v / CELL) * CELL;
  const x0 = snap(x) - SPAN, z0 = snap(z) - SPAN;
  const shut = new Uint8Array(SIDE * SIDE);
  for (let j = 0; j < SIDE; j++) for (let i = 0; i < SIDE; i++) if (!open(x0 + i * CELL, z0 + j * CELL)) shut[j * SIDE + i] = 1;
  return { x0, z0, shut };
}

const inside = (i: number, j: number) => i >= 0 && j >= 0 && i < SIDE && j < SIDE;
/** The open cell a body at x, z stands in or, pressed against something, next to. */
function cellAt(g: RouteGrid, x: number, z: number): number {
  const ci = Math.round((x - g.x0) / CELL), cj = Math.round((z - g.z0) / CELL);
  let best = -1, near = Infinity;
  for (let j = cj - 1; j <= cj + 1; j++) for (let i = ci - 1; i <= ci + 1; i++) {
    if (!inside(i, j) || g.shut[j * SIDE + i]) continue;
    const d = Math.hypot(g.x0 + i * CELL - x, g.z0 + j * CELL - z);
    if (d < near) (near = d), (best = j * SIDE + i);
  }
  return best;
}
/** Neighbours of a cell; a diagonal needs both its sides open, so nobody is sent through a corner. */
function around(g: RouteGrid, c: number, visit: (n: number) => void) {
  const i = c % SIDE, j = (c - i) / SIDE;
  const free = (a: number, b: number) => inside(a, b) && !g.shut[b * SIDE + a];
  for (let dj = -1; dj <= 1; dj++) for (let di = -1; di <= 1; di++) {
    if ((!di && !dj) || !free(i + di, j + dj) || (di && dj && !(free(i + di, j) && free(i, j + dj)))) continue;
    visit((j + dj) * SIDE + i + di);
  }
}

/** Steps from every open cell to x, z. */
export function routeField(grid: RouteGrid, x: number, z: number): RouteField {
  const steps = new Int16Array(SIDE * SIDE).fill(-1);
  const from = cellAt(grid, x, z);
  if (from >= 0) {
    const queue = [from];
    steps[from] = 0;
    for (let q = 0; q < queue.length; q++) around(grid, queue[q], (n) => { if (steps[n] < 0) (steps[n] = steps[queue[q]] + 1), queue.push(n); });
  }
  return { grid, steps };
}

/** Whether a body can walk straight from one point to another. */
export function clearLine(g: RouteGrid, ax: number, az: number, bx: number, bz: number): boolean {
  const n = Math.ceil(Math.hypot(bx - ax, bz - az) / 0.25);
  for (let k = 1; k < n; k++) {
    const i = Math.round((ax + ((bx - ax) * k) / n - g.x0) / CELL), j = Math.round((az + ((bz - az) * k) / n - g.z0) / CELL);
    if (inside(i, j) && g.shut[j * SIDE + i]) return false;
  }
  return true;
}

/** Where to walk next from x, z: a point a few steps along the way that can be walked to straight. Null when there is no way. */
export function nextOnRoute(f: RouteField, x: number, z: number): { x: number; z: number } | null {
  let c = cellAt(f.grid, x, z);
  if (c < 0 || f.steps[c] < 0) return null;
  const at = (n: number) => ({ x: f.grid.x0 + (n % SIDE) * CELL, z: f.grid.z0 + Math.floor(n / SIDE) * CELL });
  let to = at(c);
  for (let k = 0; k < 6 && f.steps[c] > 0; k++) {
    let next = c;
    around(f.grid, c, (n) => { if (f.steps[n] >= 0 && f.steps[n] < f.steps[next]) next = n; });
    if (next === c) break;
    c = next;
    if (k > 0 && !clearLine(f.grid, x, z, at(c).x, at(c).z)) break;
    to = at(c);
  }
  return to;
}
