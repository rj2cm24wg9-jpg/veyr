import { BufferGeometry, Float32BufferAttribute, Vector3, type BufferAttribute, type Matrix4 } from "three";
import { AWNING_MESH, CRATES_MESH, GOODS_MESH, SHUTTERS_MESH } from "./hearthfen-market-meshes.ts";
import { UNITS, corrinStock, type Stock } from "./hearthfen-stock.ts";
import { COVER_MESH } from "./hearthfen-supper-meshes.ts";

/**
 * The market's evening. As night comes on Corrin's stock goes under the counter, the keg and the small crate are
 * stacked, the awnings are gathered back to their beams and the shutters go up; in the morning it all comes undone in
 * the opposite order. The lanterns (hearthfen-lanterns.ts) and the doves (hearthfen-doves.ts) keep the same clock.
 *
 * Scenery only: it is read off the world's own dusk, so nothing is saved or sent, and Corrin trades at any hour. The
 * pieces are corners of the village's one signs mesh, moved here, so they add no draw.
 */
export const SUPPER = { x: 9, z: -14.4, yaw: -1.9 } as const;

/** It closes above this much night, opens again below this much, and takes this many seconds over either. */
export const SHUT = 0.16, OPEN = 0.1, LONG = 13.5;
/** When each thing is seen to, in seconds from the first */
const WHEN = { goods: [0, 3], keg: [2.5, 4.5], crate: [4, 6], awning: [6, 9], shutters: [8.5, 11], cover: [10.5, LONG] } as const;
type Job = keyof typeof WHEN;

/** Where the village stands between open (0) and shut (`LONG`). */
export class Closing {
  at = 0;
  private late = false;
  private met = false;
  /** `fresh`: whoever has only just come finds the work already done. True when something moved. */
  step(dt: number, night: number, fresh = false) {
    this.late = night > (this.late ? OPEN : SHUT);
    const was = this.at, to = this.late ? LONG : 0;
    this.at = fresh || !this.met ? to : this.late ? Math.min(to, was + dt) : Math.max(to, was - dt);
    const first = !this.met;
    this.met = true;
    return first || this.at !== was;
  }
  done(job: Job) {
    const [a, b] = WHEN[job], t = Math.min(1, Math.max(0, (this.at - a) / (b - a)));
    return t * t * (3 - 2 * t);
  }
}

/** Day place on the ground beside the stall (x, z), and the crate each is stacked on: x, top, z */
const LOOSE = {
  keg: { at: [2.62, -0.08], on: [1.98, 0.48, 0.95], r: 0.21 },
  crate: { at: [2.55, 0.55], on: [1.95, 0.48, 0.2], r: 0.27 },
} as const;
/** The two that never move */
export const STANDING = [[1.95, 0.2, 0.5, 0.06], [1.98, 0.95, 0.5, -0.3]] as const;

/** Gathers an awning back to its beam: `back` and `front` are its edges (z), `y` the height of the back one. */
const gather = (p: Vector3, k: number, back: number, front: number, y: number) => {
  const u = (p.z - back) / (front - back), hang = u > 0.95 ? (p.y - (y - 0.44)) * 0.4 : 0; // a little of the hem still hangs from the roll
  p.z += (back + 0.24 * u - p.z) * k;
  p.y += (y + 0.28 * u * (1 - u) - 0.16 * u * u + hang - p.y) * k;
};
const lift = (p: Vector3, k: number, o: (typeof LOOSE)[keyof typeof LOOSE]) => {
  const over = Math.max(0, k * 1.6 - 0.6);
  p.x += (o.on[0] - o.at[0]) * over;
  p.z += (o.on[2] - o.at[1]) * over;
  p.y += o.on[1] * Math.min(1, k * 1.6) + 0.14 * Math.sin(Math.PI * k);
};
const near = (p: Vector3, x: number, z: number) => Math.hypot(p.x - x, p.z - z);

/** Before the counter by day; up, drawn out to the lanterns' bar, and in behind the lanterns by night. */
const slide = (p: Vector3, k: number) => {
  const up = Math.min(1, k / 0.75);
  p.y += (0.92 + (p.y - 0.08) * 1.56 - p.y) * up;
  p.z -= 0.28 * Math.max(0, k * 4 - 3);
};

/** Moves one corner; what it returns, if anything, dims the corner's colour. */
type Move = (p: Vector3, c: Closing, mid: Vector3) => number | void;
const furled = (p: Vector3, k: number, back: number, front: number, y: number) => { gather(p, k, back, front, y); return 1 - 0.5 * k; };
const stow: Move = (p, c) => { const k = c.done("goods"); p.x *= 1 - 0.1 * k; p.y -= 1.12 * k; };
const PIECES: readonly (readonly [string, "stall" | "supper", Move])[] = [
  [AWNING_MESH, "stall", (p, c) => furled(p, c.done("awning"), -1.08, 1.24, 2.68)],
  [COVER_MESH, "supper", (p, c) => furled(p, c.done("cover"), -1.5, 1.42, 2.8)],
  // under the counter, and in from its ends
  [GOODS_MESH, "stall", stow],
  [SHUTTERS_MESH, "stall", (p, c, mid) => slide(p, Math.min(1, Math.max(0, c.done("shutters") * 1.25 - (mid.x > 0 ? 0.25 : 0))))],
  [CRATES_MESH, "stall", (p, c, mid) => {
    for (const job of ["keg", "crate"] as const) if (near(mid, LOOSE[job].at[0], LOOSE[job].at[1]) < LOOSE[job].r) lift(p, c.done(job), LOOSE[job]);
  }],
];

/** Where the stall's doves sit once its awning is gathered: along the top of the roll. */
export const ROLL = (() => { const p = new Vector3(0, 0, 0.1); gather(p, 1, -1.08, 1.24, 2.68); return { y: p.y, z: p.z }; })();

/** What of it stops a walker, as [x, z, half-width, still there]. */
export const blocks = (closing: Closing) => [
  ...STANDING.map(([x, z, w]) => [x, z, w * 0.6, () => true] as const),
  ...(["keg", "crate"] as const).map((job) => [...LOOSE[job].at, LOOSE[job].r, () => closing.done(job) < 0.5] as const),
];

/** `unpack` is the market's own; `uv` is a plain white spot on the signs' sheet, `leaf` the shutter painted there (left, bottom, width, height). */
export function buildClosing(unpack: (mesh: string) => BufferGeometry, uv: readonly [number, number], leaf: readonly [number, number, number, number], frames: Record<"stall" | "supper", Matrix4>, closing: Closing, stock: Stock = corrinStock) {
  // a thing that has been bought is drawn down to nothing, inside the counter
  const sold = UNITS.map((u) => [u.mesh, "stall", ((p, c) => { if (u.n >= stock.left[u.item]) p.set(0, 0.45, 0.55); else stow(p, c, p); }) as Move] as const);
  const all = [...PIECES, ...sold];
  const parts = all.map(([mesh, on, move]) => ({ geo: unpack(mesh), on: frames[on], move }));
  const day = Float32Array.from(parts.flatMap((p) => [...p.geo.getAttribute("position").array])), corners = day.length / 3;
  const geo = new BufferGeometry();
  geo.setAttribute("position", new Float32BufferAttribute(new Float32Array(corners * 3), 3));
  geo.setAttribute("normal", new Float32BufferAttribute(new Float32Array(corners * 3), 3));
  geo.setAttribute("uv", new Float32BufferAttribute(parts.flatMap(({ geo: g }, i) => {
    const p = g.getAttribute("position");
    return Array.from({ length: p.count }, (_, k) => {
      if (all[i][0] !== SHUTTERS_MESH) return uv;
      const x = Math.abs(p.getX(k)); // the two are each other's mirror: their latches meet
      return [leaf[0] + ((x - 0.01) / 1.39) * leaf[2], leaf[1] + ((p.getY(k) - 0.08) / 0.79) * leaf[3]];
    });
  }).flat(), 2));
  const paint = Float32Array.from(parts.flatMap((p) => [...p.geo.getAttribute("color").array]));
  geo.setAttribute("color", new Float32BufferAttribute(paint.slice(), 3));
  const v = [new Vector3(), new Vector3(), new Vector3()], mid = new Vector3(), n = new Vector3(), e = new Vector3();
  /** Writes everything as it stands now into `at`, `nor` and `col`, from corner `first` on. */
  const pose = (at: BufferAttribute, nor: BufferAttribute, col: BufferAttribute, first: number) => {
    let i = 0;
    for (const { geo: g, on, move } of parts) for (const end = i + g.getAttribute("position").count; i < end; i += 3) {
      v.forEach((p, k) => p.fromArray(day, (i + k) * 3));
      mid.copy(v[0]).add(v[1]).add(v[2]).divideScalar(3);
      v.forEach((p, k) => {
        const c = (i + k) * 3, dim = move(p, closing, mid) ?? 1;
        col.setXYZ(first + i + k, paint[c] * dim, paint[c + 1] * dim, paint[c + 2] * dim);
        p.applyMatrix4(on);
      });
      n.subVectors(v[1], v[0]).cross(e.subVectors(v[2], v[0]));
      if (n.lengthSq() < 1e-14) n.set(0, 1, 0);
      n.normalize();
      v.forEach((p, k) => { at.setXYZ(first + i + k, p.x, p.y, p.z); nor.setXYZ(first + i + k, n.x, n.y, n.z); });
    }
    for (const a of [at, nor, col]) { a.addUpdateRange(first * 3, corners * 3); a.needsUpdate = true; }
  };
  pose(geo.getAttribute("position") as BufferAttribute, geo.getAttribute("normal") as BufferAttribute, geo.getAttribute("color") as BufferAttribute, 0);
  return { geo, corners, pose };
}
