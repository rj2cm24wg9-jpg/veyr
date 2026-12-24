import { Box3, BufferAttribute, Frustum, Matrix4, StaticDrawUsage, Vector3, type Camera, type InterleavedBufferAttribute, type Mesh } from "three";
import { lowTier } from "./lowTier.ts";

/** ways across the land a mesh is sorted by: east, south, and the two diagonals between */
const WAYS = [[1, 0], [0, 1], [1, 1], [1, -1]] as const;
/** strips the mesh is cut into along each way */
const STRIPS = 24;
/** vertices may be moved this far by a material (wind, a brush past) and still count as in their strip, in metres */
const LOOSE = 1;
/** lighter meshes are left whole: there is little to save */
const WORTH = 1500;

/** faces this near to one another, in metres, and facing the same way are taken to lie one on the other */
const LAID = 0.02;
/** and are looked for among those in the same few metres */
const CELL = 3;

const frustum = new Frustum(), toClip = new Matrix4();

/**
 * For each triangle, one that stands for it and all that lie on it, face to face (a doorstep let into a floor, two walls run
 * through each other at a corner). Which of them shows is settled by which is listed last, so they must keep their order.
 */
function laid(pos: BufferAttribute | InterleavedBufferAttribute, list: ArrayLike<number>) {
  const n = list.length / 3, head = Uint32Array.from({ length: n }, (_, t) => t);
  const root = (t: number) => { while (head[t] !== t) t = head[t] = head[head[t]]; return t; };
  // measured from the first of them: lands lie thousands of metres out, where numbers are coarse
  const at = new Float32Array(n * 9), out = new Float32Array(n * 3), box = new Float32Array(n * 6);
  const a = new Vector3(), b = new Vector3(), c = new Vector3(), from = new Vector3().fromBufferAttribute(pos, list[0]);
  const near = new Map<number, number[]>();
  for (let t = 0; t < n; t++) {
    [a, b, c].forEach((p, k) => p.fromBufferAttribute(pos, list[t * 3 + k]).sub(from).toArray(at, t * 9 + k * 3));
    for (let k = 0; k < 3; k++) {
      box[t * 6 + k] = Math.min(at[t * 9 + k], at[t * 9 + 3 + k], at[t * 9 + 6 + k]);
      box[t * 6 + 3 + k] = Math.max(at[t * 9 + k], at[t * 9 + 3 + k], at[t * 9 + 6 + k]);
    }
    b.sub(a).cross(c.sub(a)).normalize().toArray(out, t * 3);
    const [x0, y0, z0, x1, y1, z1] = [0, 1, 2, 3, 4, 5].map((k) => Math.floor((box[t * 6 + k] + (k < 3 ? -LAID : LAID)) / CELL));
    for (let x = x0; x <= x1; x++) for (let y = y0; y <= y1; y++) for (let z = z0; z <= z1; z++) {
      const key = ((x + 4096) * 8192 + y + 4096) * 8192 + z + 4096, there = near.get(key);
      if (there) there.push(t);
      else near.set(key, [t]);
    }
  }
  /** every corner of t is on the plane of s */
  const on = (s: number, t: number) => {
    for (let k = 0; k < 9; k += 3) if (Math.abs(out[s * 3] * (at[t * 9 + k] - at[s * 9]) + out[s * 3 + 1] * (at[t * 9 + k + 1] - at[s * 9 + 1]) + out[s * 3 + 2] * (at[t * 9 + k + 2] - at[s * 9 + 2])) > LAID) return false;
    return true;
  };
  for (const cell of near.values()) for (let i = 0; i < cell.length; i++) for (let j = i + 1; j < cell.length; j++) {
    const s = cell[i], t = cell[j];
    if (out[s * 3] * out[t * 3] + out[s * 3 + 1] * out[t * 3 + 1] + out[s * 3 + 2] * out[t * 3 + 2] < 0.999) continue;
    if (meet(box, s, t) && (on(s, t) || on(t, s))) head[root(t)] = root(s);
  }
  for (let t = 0; t < n; t++) head[t] = root(t);
  return head;
}

/** whether two flat shapes share ground, and not just an edge: their boxes touch, and overlap along at least two ways */
function meet(box: Float32Array, s: number, t: number) {
  let ways = 0;
  for (let k = 0; k < 3; k++) {
    const shared = Math.min(box[s * 6 + 3 + k], box[t * 6 + 3 + k]) - Math.max(box[s * 6 + k], box[t * 6 + k]);
    if (shared < -LAID) return false;
    if (shared > LAID) ways++;
  }
  return ways > 1;
}

/**
 * Low: a land's ground, and all of its masonry of one material, is one mesh each, so that it costs one draw. The price was that
 * all of it was drawn whichever way you faced. This keeps the one draw and leaves out what lies off to the side or behind.
 *
 * The triangles are listed four times over, each time sorted another way across the land. A draw takes one unbroken run of
 * a list; each time the mesh is drawn, the shortest run that holds everything in view is the one used. No vertex, material or shader changes.
 */
export function viewSpan(mesh: Mesh) {
  const geo = mesh.geometry, index = geo.index, pos = geo.getAttribute("position");
  const see = Array.isArray(mesh.material) || mesh.material.transparent; // see-through things are drawn in the order they were listed
  // someone else already chooses what is drawn of this one, or looks at it as it is drawn
  const kept = index?.usage !== StaticDrawUsage || geo.drawRange.start !== 0 || geo.drawRange.count !== Infinity || Object.hasOwn(mesh, "onBeforeRender");
  if (!index || kept || see || index.count / 3 < WORTH) return false;
  const n = index.count / 3, old = index.array;
  const out = new (old.constructor as Uint32ArrayConstructor)(index.count * WAYS.length);
  const strips: { start: number; count: number; box: Box3 }[][] = [];
  const mid = new Float32Array(n), v = new Vector3(), one = laid(pos, old);
  let at = 0;
  for (const [ax, az] of WAYS) {
    let lo = Infinity, hi = -Infinity;
    for (let t = 0; t < n; t++) {
      let m = 0;
      for (let k = 0; k < 3; k++) m += pos.getX(old[t * 3 + k]) * ax + pos.getZ(old[t * 3 + k]) * az;
      mid[t] = m / 3;
    }
    for (let t = 0; t < n; t++) {
      mid[t] = mid[one[t]]; // those that lie on one another go into one strip, and there stay in the order they were listed
      lo = Math.min(lo, mid[t]);
      hi = Math.max(hi, mid[t]);
    }
    const lists: number[][] = Array.from({ length: STRIPS }, () => []);
    for (let t = 0; t < n; t++) lists[Math.min(STRIPS - 1, Math.floor(((mid[t] - lo) / (hi - lo || 1)) * STRIPS))].push(t);
    strips.push(lists.filter((l) => l.length).map((list) => {
      const start = at, box = new Box3();
      for (const t of list) for (let k = 0; k < 3; k++) {
        out[at++] = old[t * 3 + k];
        box.expandByPoint(v.fromBufferAttribute(pos, old[t * 3 + k]));
      }
      return { start, count: at - start, box: box.expandByScalar(LOOSE) };
    }));
  }
  geo.setIndex(new BufferAttribute(out, 1));
  geo.setDrawRange(0, index.count);

  mesh.onBeforeRender = (_r, _s, camera: Camera) => {
    frustum.setFromProjectionMatrix(toClip.multiplyMatrices(camera.projectionMatrix, camera.matrixWorldInverse).multiply(mesh.matrixWorld), camera.coordinateSystem, camera.reversedDepth);
    let start = 0, count = Infinity;
    for (const way of strips) {
      let a = 0, b = way.length - 1;
      while (a <= b && !frustum.intersectsBox(way[a].box)) a++;
      while (b > a && !frustum.intersectsBox(way[b].box)) b--;
      const run = a > b ? 0 : way[b].start + way[b].count - way[a].start;
      if (run < count) { count = run; start = run ? way[a].start : 0; }
    }
    geo.setDrawRange(start, count);
  };
  // the sun looks from elsewhere, and is only asked on the higher tiers: it gets all of it, once
  mesh.onBeforeShadow = () => geo.setDrawRange(0, index.count);
  return true;
}

/** On Low, for a land's still meshes: its ground and its merged batches. Not its woods, which choose their own triangles as you walk. */
export function viewSpans(meshes: readonly Mesh[]) {
  if (lowTier()) for (const m of meshes) viewSpan(m);
}
