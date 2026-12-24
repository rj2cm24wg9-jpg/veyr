import * as THREE from "three";
import type { ModelActor } from "./models";
import { lowTier } from "./lowTier.ts";

/**
 * Low tier: a townsperson far down the street is a few dozen pixels tall but costs as much as one you are talking to.
 * Give the body shorter triangle lists over the same vertices, skinning and paint, and pick one by the camera's distance
 * just before it is drawn. `drift` is how far a surface may move, in metres: under one phone pixel from `from` metres on.
 * Nearer than the first distance the body is drawn exactly as it was made.
 */
export const FAR_BODY = [{ from: 13, drift: 0.02 }, { from: 26, drift: 0.045 }] as const;
const MIN_TRIANGLES = 400;
/** the distances are for the usual 60 degree view; a zoomed-in camera pushes them out */
const USUAL = Math.tan(Math.PI / 6);
const at = new THREE.Vector3(), eye = new THREE.Vector3();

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
})());

/** Which list to draw: 0 is the whole body. */
export function farLevel(distance: number, tanHalfFov = USUAL) {
  const d = (distance * tanHalfFov) / USUAL;
  let level = 0;
  while (level < FAR_BODY.length && d >= FAR_BODY[level]!.from) level++;
  return level;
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
  // a body at rest is about as tall, or as wide across the arms, as a person: that gives the file's own unit
  const size = new THREE.Box3().setFromArray(points).getSize(at);
  const metre = Math.max(size.x, size.y, size.z) / 1.8;
  const whole = Uint32Array.from(from.index!.array);
  const lists: Uint32Array[] = [whole];
  for (const { drift } of FAR_BODY) {
    const e = drift * metre;
    // paint matters as much as shape: a swatch of the atlas is an eighth of it across
    const [list] = s.simplifyWithAttributes(whole, points, 3, looks, 5, [e * 0.3, e * 0.3, e * 0.3, metre * 0.3, metre * 0.3], null, 0, e, ["ErrorAbsolute"]);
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
  const geometry = from.clone(); // the template's own stays as it is
  geometry.setIndex(new THREE.BufferAttribute(all, 1));
  geometry.setDrawRange(0, runs[0]!.count);
  mesh.geometry = geometry;
  a.ownGeometry(mesh);
  mesh.onBeforeRender = (_r, _s, camera) => {
    // a switch to a higher quality keeps this person standing: whole again at any distance
    const away = at.setFromMatrixPosition(mesh.matrixWorld).distanceTo(eye.setFromMatrixPosition(camera.matrixWorld));
    const run = runs[lowTier() ? farLevel(away, 1 / camera.projectionMatrix.elements[5]!) : 0]!;
    geometry.setDrawRange(run.start, run.count);
  };
  mesh.onBeforeShadow = () => geometry.setDrawRange(0, runs[0]!.count);
}
