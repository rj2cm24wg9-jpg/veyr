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
export const FAR_BODY = [{ pixels: 26, drift: 0.018 }, { pixels: 13, drift: 0.035 }, { pixels: 5, drift: 0.09 }] as const;
const MIN_TRIANGLES = 400;
/** a still thing has to be worth the work */
const MIN_THING = 1200;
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
function unitsPerMetre(mesh: THREE.Mesh, points: Float32Array) {
  const body = mesh as THREE.SkinnedMesh;
  const spread = (list: THREE.Vector3[]) => {
    const mid = list.reduce((t, v) => t.add(v), new THREE.Vector3()).divideScalar(list.length);
    return Math.sqrt(list.reduce((t, v) => t + v.distanceToSquared(mid), 0) / list.length);
  };
  const file: THREE.Vector3[] = [], stood: THREE.Vector3[] = [];
  const step = Math.max(1, Math.floor(points.length / 3 / 300));
  for (let i = 0; i < points.length / 3; i += step) {
    const v = new THREE.Vector3().fromArray(points, i * 3);
    file.push(v);
    stood.push((body.isSkinnedMesh ? body.applyBoneTransform(i, v.clone()) : v.clone()).applyMatrix4(mesh.matrixWorld));
  }
  return spread(file) / spread(stood);
}

type Thinned = { geometry: THREE.BufferGeometry; runs: { start: number; count: number }[] };
/** one copy for all who wear the same body, or are the same stone at about the same size; it goes when the file's own does */
const made = new WeakMap<THREE.BufferGeometry, { metre: number; work: Promise<Thinned | null> }[]>();
/** how many times larger or smaller still counts as that: a stride or a crouch changes how large a body measures */
const SAME = Math.SQRT2;
/** lists that save less than this are not worth a copy */
const WORTH = 0.9;
/**
 * More than this left at the farthest: the paint is cut into so many islands that little is left to join. Then, and only out
 * there, triangles are joined across the cuts, holding the outline and above all the paint closer: any nearer, or any
 * looser, a grey wolf turns tan.
 */
const STUCK = 0.7;
const ACROSS = { drift: 0.06, paint: 4 };
/** lets a frame be drawn between one heavy piece of work and the next */
export const breathe = () => new Promise<void>((done) => setTimeout(done, 0));
/** set while this file lets go of a file's own buffers, for the copy to stay */
let letting = false;
const thinned = new WeakSet<THREE.Mesh>();
/** true for a mesh whose drawing hook is only this file's */
export const isThinned = (m: THREE.Mesh) => thinned.has(m);

/** Call once the actor is sized, dressed and merged. A failure leaves the whole body in use. */
export async function thinFarBody(a: ModelActor): Promise<void> {
  const bodies: THREE.SkinnedMesh[] = [];
  a.root.traverse((o) => {
    const m = o as THREE.SkinnedMesh;
    if (m.isSkinnedMesh && m.visible && fits(m, MIN_TRIANGLES)) bodies.push(m);
  });
  if (!bodies.length) return;
  try {
    const s = await simplifier();
    a.root.updateMatrixWorld(true);
    for (const m of bodies) if (await thin(m, s)) a.ownGeometry(m);
  } catch (e) {
    console.warn("far townsfolk keep their full bodies", e);
  }
}

/** Is this heavy enough, and of a kind, to be thinned where it is? A body joined for one creature alone would cost as much for each. */
export const canThin = (m: THREE.Mesh) => fits(m, MIN_THING) && m.onBeforeRender === THREE.Object3D.prototype.onBeforeRender && !((m as THREE.SkinnedMesh).isSkinnedMesh && m.name === "merged_parts");

/** The same for one thing out in the land: a fallen tree, a boulder, a creature of a kind there are many of. */
export async function thinFarThing(m: THREE.Mesh): Promise<void> {
  if (!canThin(m)) return;
  try {
    await thin(m, await simplifier());
  } catch (e) {
    console.warn("a far thing keeps its full shape", e);
  }
}

function fits(m: THREE.Mesh, least: number) {
  const g = m.geometry, index = g.index;
  return !!index && index.count >= least * 3 && index.usage === THREE.StaticDrawUsage && !Array.isArray(m.material) && !g.groups.length
    && !Object.keys(g.morphAttributes).length && g.drawRange.start === 0 && g.drawRange.count === Infinity && !thinned.has(m)
    && (g.getAttribute("position") as THREE.BufferAttribute).usage !== THREE.DynamicDrawUsage;
}

/** Gives the mesh its shorter lists. True if it now wears a copy of its geometry. */
async function thin(mesh: THREE.Mesh, s: Simplifier) {
  const from = mesh.geometry, pos = from.getAttribute("position");
  const points = new Float32Array(pos.count * 3);
  for (let i = 0; i < pos.count; i++) points.set([pos.getX(i), pos.getY(i), pos.getZ(i)], i * 3);
  const metre = unitsPerMetre(mesh, points);
  if (!Number.isFinite(metre) || metre <= 0) return false;
  // what may drift unseen on a pebble would show on the same stone made large, so each size has its own
  const sizes = made.get(from) ?? [];
  made.set(from, sizes);
  let one = sizes.find((q) => Math.max(q.metre / metre, metre / q.metre) < SAME);
  if (!one) {
    const painted = [mesh.material].flat().some((m) => m.vertexColors);
    const fresh = (one = { metre, work: shorten(from, points, metre, s, mesh.name === "merged_parts", painted) });
    sizes.push(fresh);
    fresh.work.catch(() => sizes.splice(sizes.indexOf(fresh), 1)); // another may try again
  }
  const t = await one.work;
  if (!t || mesh.geometry !== from || thinned.has(mesh)) return false; // it may have been changed meanwhile
  const { geometry, runs } = t;
  if (geometry !== from) {
    mesh.geometry = geometry;
    letting = true;
    from.dispose(); // its buffers go; whoever still draws it gets them back, and lets them go in turn here
    letting = false;
  }
  thinned.add(mesh);
  mesh.onBeforeRender = (renderer, _s, camera) => {
    const away = at.setFromMatrixPosition(mesh.matrixWorld).distanceTo(eye.setFromMatrixPosition(camera.matrixWorld));
    const pixels = (renderer.getDrawingBufferSize(screen).y * camera.projectionMatrix.elements[5]!) / 2 / away;
    // a switch to a higher quality keeps this one standing: whole again at any distance
    const run = runs[lowTier() ? farLevel(pixels) : 0]!;
    geometry.setDrawRange(run.start, run.count);
  };
  mesh.onBeforeShadow = () => geometry.setDrawRange(0, runs[0]!.count);
  return geometry !== from;
}

async function shorten(from: THREE.BufferGeometry, points: Float32Array, metre: number, s: Simplifier, joined: boolean, painted: boolean): Promise<Thinned | null> {
  const nor = from.getAttribute("normal"), uv = from.getAttribute("uv");
  const n = points.length / 3, looks = new Float32Array(n * 5);
  for (let i = 0; i < n; i++) {
    if (nor) looks.set([nor.getX(i), nor.getY(i), nor.getZ(i)], i * 5);
    if (uv) looks.set([uv.getX(i), uv.getY(i)], i * 5 + 3);
  }
  const whole = Uint32Array.from(from.index!.array);
  const lists: Uint32Array[] = [whole];
  for (const { drift } of FAR_BODY) {
    await breathe();
    const [list] = s.simplifyWithAttributes(whole, points, 3, looks, 5, [NORMAL, NORMAL, NORMAL, PAINT, PAINT], null, 0, drift * metre, ["ErrorAbsolute"]);
    lists.push(list.length ? list : lists.at(-1)!); // never nothing at all: how small is too small to draw is far-small.ts's to say
  }
  if (uv && !painted && lists.at(-1)!.length > whole.length * STUCK) { // paint laid on the corners themselves is not looked at here
    await breathe();
    const [list] = s.simplifyWithAttributes(whole, points, 3, looks, 5, [NORMAL, NORMAL, NORMAL, ACROSS.paint, ACROSS.paint], null, 0, ACROSS.drift * metre, ["ErrorAbsolute", "Permissive"]);
    if (list.length) lists[lists.length - 1] = list;
  }
  if (lists.at(-1)!.length > whole.length * WORTH) return null;
  const all = n > 65535 ? new Uint32Array(lists.reduce((t, l) => t + l.length, 0)) : new Uint16Array(lists.reduce((t, l) => t + l.length, 0));
  const runs: Thinned["runs"] = [];
  let start = 0;
  for (const list of lists) {
    all.set(list, start);
    runs.push({ start, count: list.length });
    start += list.length;
  }
  // joined parts are this one's alone (partmerge.ts); any other is shared with the template and stays as it is
  const geometry = joined ? from : from.clone();
  if (joined) from.dispose(); // should it have been drawn already, its buffers go and come back with the longer list
  geometry.setIndex(new THREE.BufferAttribute(all, 1));
  geometry.setDrawRange(0, runs[0]!.count);
  // when whoever owns the file's own is done with it, so is the copy
  if (!joined) from.addEventListener("dispose", () => { if (!letting) geometry.dispose(); });
  return { geometry, runs };
}
