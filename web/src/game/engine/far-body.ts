import * as THREE from "three";
import type { ModelActor } from "./models";
import { lowTier } from "./lowTier.ts";

/**
 * Low tier: a townsperson far down the street is a few dozen pixels tall but costs as much as one you are talking to.
 * Give the body shorter triangle lists over the same vertices, skinning and paint, and pick one by how large the person
 * is on the screen just before they are drawn. `pixels` is the height of a metre there at which a list takes over, and
 * `drift` how far, in metres, its surface may typically move: about half a pixel at that size. Any larger than the first
 * (nearer than 13 m on a phone held sideways, 24 m held upright) the body is drawn exactly as it was made.
 */
export const FAR_BODY = [{ pixels: 26, drift: 0.018 }, { pixels: 13, drift: 0.035 }] as const;
const MIN_TRIANGLES = 400;
/** how much a turned normal and a shifted atlas coordinate count against a moved surface, on a body scaled to 1 */
const NORMAL = 0.02, PAINT = 0.2;
const at = new THREE.Vector3(), eye = new THREE.Vector3(), screen = new THREE.Vector2();

type Simplifier = {
  ready: Promise<void>;
  simplifyWithAttributes(index: Uint32Array, points: Float32Array, pointStride: number, looks: Float32Array, lookStride: number, weights: number[], locked: Uint8Array | null, target: number, error: number, flags: string[]): [Uint32Array, number];
};
let loading: Promise<Simplifier> | null = null;
/** meshoptimizer's simplifier, which three ships; fetched on Low only */
const simplifier = () => (loading ??= (async () => {
  // @ts-expect-error three's types leave this module out
  const m = (await import("three/examples/jsm/libs/meshopt_simplifier.module.js")).MeshoptSimplifier as Simplifier;
  await m.ready;
  return m;
})().catch((e) => {
  loading = null; // one dropped request: the next person asks again
  throw e;
}));

/** Which list to draw for a person whose metre is this many pixels tall: 0 is the whole body. */
export function farLevel(pixels: number) {
  let level = 0;
  while (level < FAR_BODY.length && pixels <= FAR_BODY[level]!.pixels) level++;
  return level;
}

/** The file's own units in one metre of the person as they stand, whatever the rig and its scales make of them. */
function unitsPerMetre(mesh: THREE.SkinnedMesh, points: Float32Array) {
  const spread = (list: THREE.Vector3[]) => {
    const mid = list.reduce((t, v) => t.add(v), new THREE.Vector3()).divideScalar(list.length);
    return Math.sqrt(list.reduce((t, v) => t + v.distanceToSquared(mid), 0) / list.length);
  };
  const file: THREE.Vector3[] = [], stood: THREE.Vector3[] = [];
  const step = Math.max(1, Math.floor(points.length / 3 / 300));
  for (let i = 0; i < points.length / 3; i += step) {
    const v = new THREE.Vector3().fromArray(points, i * 3);
    file.push(v);
    stood.push(mesh.applyBoneTransform(i, v.clone()).applyMatrix4(mesh.matrixWorld));
  }
  return spread(file) / spread(stood);
}

/** Call once the actor is sized, dressed and merged, before it is first drawn. A failure leaves the whole body in use. */
export async function thinFarBody(a: ModelActor): Promise<void> {
  const bodies: THREE.SkinnedMesh[] = [];
  a.root.traverse((o) => {
    const m = o as THREE.SkinnedMesh;
    if (m.isSkinnedMesh && m.visible && !Array.isArray(m.material) && !m.geometry.groups.length && (m.geometry.index?.count ?? 0) >= MIN_TRIANGLES * 3) bodies.push(m);
  });
  if (!bodies.length) return;
  try {
    const s = await simplifier();
    a.root.updateMatrixWorld(true);
    for (const m of bodies) thin(m, a, s);
  } catch (e) {
    console.warn("far townsfolk keep their full bodies", e);
  }
}

function thin(mesh: THREE.SkinnedMesh, a: ModelActor, s: Simplifier) {
  const from = mesh.geometry;
  const pos = from.getAttribute("position"), nor = from.getAttribute("normal"), uv = from.getAttribute("uv");
  const n = pos.count, points = new Float32Array(n * 3), looks = new Float32Array(n * 5);
  for (let i = 0; i < n; i++) {
    points.set([pos.getX(i), pos.getY(i), pos.getZ(i)], i * 3);
    if (nor) looks.set([nor.getX(i), nor.getY(i), nor.getZ(i)], i * 5);
    if (uv) looks.set([uv.getX(i), uv.getY(i)], i * 5 + 3);
  }
  const metre = unitsPerMetre(mesh, points);
  if (!Number.isFinite(metre) || metre <= 0) return;
  const whole = Uint32Array.from(from.index!.array);
  const lists: Uint32Array[] = [whole];
  for (const { drift } of FAR_BODY) {
    const [list] = s.simplifyWithAttributes(whole, points, 3, looks, 5, [NORMAL, NORMAL, NORMAL, PAINT, PAINT], null, 0, drift * metre, ["ErrorAbsolute"]);
    lists.push(list);
  }
  const total = lists.reduce((t, l) => t + l.length, 0);
  const all = n > 65535 ? new Uint32Array(total) : new Uint16Array(total);
  const runs: { start: number; count: number }[] = [];
  let start = 0;
  for (const list of lists) {
    all.set(list, start);
    runs.push({ start, count: list.length });
    start += list.length;
  }
  // joined parts are this person's alone (partmerge.ts); any other body is shared with the template and stays as it is
  const geometry = mesh.name === "merged_parts" ? from : from.clone();
  geometry.setIndex(new THREE.BufferAttribute(all, 1));
  geometry.setDrawRange(0, runs[0]!.count);
  if (geometry !== from) {
    mesh.geometry = geometry;
    a.ownGeometry(mesh);
  }
  mesh.onBeforeRender = (renderer, _s, camera) => {
    const away = at.setFromMatrixPosition(mesh.matrixWorld).distanceTo(eye.setFromMatrixPosition(camera.matrixWorld));
    const pixels = (renderer.getDrawingBufferSize(screen).y * camera.projectionMatrix.elements[5]!) / 2 / away;
    // a switch to a higher quality keeps this person standing: whole again at any distance
    const run = runs[lowTier() ? farLevel(pixels) : 0]!;
    geometry.setDrawRange(run.start, run.count);
  };
  mesh.onBeforeShadow = () => geometry.setDrawRange(0, runs[0]!.count);
}
