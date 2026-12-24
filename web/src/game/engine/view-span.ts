import { Box3, BufferAttribute, Frustum, Matrix4, StaticDrawUsage, Vector3, type Camera, type Mesh } from "three";
import { lowTier } from "./lowTier.ts";

/** ways across the land a mesh is sorted by: east, south, and the two diagonals between */
const WAYS = [[1, 0], [0, 1], [1, 1], [1, -1]] as const;
/** strips the mesh is cut into along each way */
const STRIPS = 24;
/** vertices may be moved this far by a material (wind, a brush past) and still count as in their strip, in metres */
const LOOSE = 1;
/** lighter meshes are left whole: there is little to save */
const WORTH = 1500;

const frustum = new Frustum(), toClip = new Matrix4();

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
  const mid = new Float32Array(n), v = new Vector3();
  let at = 0;
  for (const [ax, az] of WAYS) {
    let lo = Infinity, hi = -Infinity;
    for (let t = 0; t < n; t++) {
      let m = 0;
      for (let k = 0; k < 3; k++) m += pos.getX(old[t * 3 + k]) * ax + pos.getZ(old[t * 3 + k]) * az;
      mid[t] = m / 3;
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
