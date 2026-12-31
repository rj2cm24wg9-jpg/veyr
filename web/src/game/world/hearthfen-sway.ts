import { BufferGeometry, Float32BufferAttribute, Matrix4, Vector3, type BufferAttribute } from "three";

/**
 * What hangs about the well and the noticeboard, and never hangs quite still: two signs on their straps, the well's
 * bucket on its rope, and the papers, which lift at their loose ends. A light breeze moves them, and so does someone
 * hurrying past.
 *
 * Scenery only: nothing is saved or sent. These are corners of the village's one signs mesh, moved here, so they add no draw.
 */
export type Hung = {
  /** its pivot, or for a paper its middle: y up, z out */
  on: Matrix4; geos: BufferGeometry[];
  /** how freely it takes the breeze, and its length in metres, which sets its beat */
  swing: number; long: number;
  /** a rope swings every way, a strap only to and fro */
  round?: boolean;
  /** a paper: half its height. It is nailed at the top and only its foot lifts */
  lift?: number;
};
/** Beyond this from the noticeboard it all holds still. */
export const SWAY_REACH = 45;
/** The furthest anything swings, radians: a sign must not strike what it hangs before. */
export const MOST = 0.2;
const NEAR = 2.2, DRAG = 0.55;

/** The breeze: slow gusts with a lull between, from about -1 to 1. */
export const breeze = (t: number, seed: number) => (0.55 + 0.45 * Math.sin(t * 0.23 + seed * 0.4)) * (0.6 * Math.sin(t * 0.9 + seed) + 0.4 * Math.sin(t * 1.7 + seed * 2.3));

export class Sway {
  /** each one's swing towards its front (x) and along itself (z), and how far a paper's foot stands off (up) */
  readonly now: { x: number; z: number; up: number }[];
  private readonly pace: { x: number; z: number }[];
  private readonly at: { x: number; z: number }[];
  private readonly hung: readonly Hung[];
  private was: { x: number; z: number } | null = null;
  private t = 0;
  constructor(hung: readonly Hung[]) {
    this.hung = hung;
    this.now = hung.map(() => ({ x: 0, z: 0, up: 0 }));
    this.pace = hung.map(() => ({ x: 0, z: 0 }));
    this.at = hung.map((h) => { const p = new Vector3().setFromMatrixPosition(h.on); return { x: p.x, z: p.z }; });
  }
  step(dt: number, you: { x: number; z: number }) {
    this.t += dt;
    const run = this.was ? Math.min(8, Math.hypot(you.x - this.was.x, you.z - this.was.z) / dt) : 0;
    this.was = { x: you.x, z: you.z };
    this.hung.forEach((h, i) => {
      const n = this.now[i], v = this.pace[i], gust = breeze(this.t, i * 1.9);
      const stir = run * Math.max(0, 1 - Math.hypot(you.x - this.at[i].x, you.z - this.at[i].z) / NEAR);
      if (h.lift) {
        n.up += (Math.max(0, 0.018 + 0.022 * gust + 0.012 * Math.min(4, stir)) - n.up) * Math.min(1, dt * 5);
        return;
      }
      // small steps, so a slow phone swings as a fast one does
      const steps = Math.ceil(dt / 0.02), d = dt / steps, pull = 9.8 / h.long;
      for (let k = 0; k < steps; k++) for (const way of h.round ? (["x", "z"] as const) : (["x"] as const)) {
        const push = (way === "x" ? gust : breeze(this.t + 40, i)) * 0.045 * h.swing * pull + stir * 0.9;
        v[way] += (push - pull * n[way] - DRAG * 2 * v[way]) * d;
        n[way] += v[way] * d;
        if (Math.abs(n[way]) > MOST) { n[way] = Math.sign(n[way]) * MOST; v[way] = 0; }
      }
    });
  }
}

/** Has it moved by a third of a millimetre (or of a milliradian) since it was last written? If so, `was` takes it down. */
export function stirred(was: number[], now: readonly number[]) {
  if (now.every((v, i) => Math.abs(v - was[i]) < 3e-4)) return false;
  was.splice(0, was.length, ...now);
  return true;
}

/** `uv` is a plain white spot on the signs' sheet, for the pieces that are painted by their corners. */
export function buildSway(hung: readonly Hung[], uv: readonly [number, number], sway: Sway) {
  const flat = hung.map((h) => h.geos.map((g) => (g.index ? g.toNonIndexed() : g)));
  const all = (key: string, fill: (corners: number) => number[]) =>
    Float32Array.from(flat.flatMap((gs) => gs.flatMap((g) => (g.getAttribute(key) ? [...g.getAttribute(key).array] : fill(g.getAttribute("position").count)))));
  const rest = all("position", () => []), nor0 = all("normal", () => []), corners = rest.length / 3;
  const counts = flat.map((gs) => gs.reduce((n, g) => n + g.getAttribute("position").count, 0));
  const geo = new BufferGeometry();
  geo.setAttribute("position", new Float32BufferAttribute(new Float32Array(corners * 3), 3));
  geo.setAttribute("normal", new Float32BufferAttribute(new Float32Array(corners * 3), 3));
  geo.setAttribute("uv", new Float32BufferAttribute(all("uv", (n) => Array.from({ length: n }, () => uv).flat()), 2));
  geo.setAttribute("color", new Float32BufferAttribute(all("color", (n) => Array(n * 3).fill(1)), 3));
  const m = new Matrix4(), q = new Matrix4(), p = new Vector3();
  const was = hung.map((): number[] => []);
  let into: BufferAttribute | null = null, from = 0;
  /** Writes everything that hangs otherwise than last time into `at` and `nor`, from corner `first` on. */
  const pose = (at: BufferAttribute, nor: BufferAttribute, first: number) => {
    if (at !== into || first !== from) for (const w of was) w.length = 0;
    into = at; from = first;
    let i = 0, lo = corners, hi = 0;
    hung.forEach((h, k) => {
      const { x, z, up } = sway.now[k];
      if (!stirred(was[k], [x, z, up])) return void (i += counts[k]);
      lo = Math.min(lo, i); hi = i + counts[k];
      m.copy(h.on);
      if (!h.lift) m.multiply(q.makeRotationX(-x)).multiply(q.makeRotationZ(z));
      for (const end = i + counts[k]; i < end; i++) {
        p.fromArray(rest, i * 3);
        if (h.lift && p.y < 0) { p.z += up; p.y += up * 0.3; }
        p.applyMatrix4(m);
        at.setXYZ(first + i, p.x, p.y, p.z);
        p.fromArray(nor0, i * 3).transformDirection(m);
        nor.setXYZ(first + i, p.x, p.y, p.z);
      }
    });
    if (hi > lo) for (const a of [at, nor]) { a.addUpdateRange((first + lo) * 3, (hi - lo) * 3); a.needsUpdate = true; }
  };
  pose(geo.getAttribute("position") as BufferAttribute, geo.getAttribute("normal") as BufferAttribute, 0);
  return { geo, corners, pose };
}
