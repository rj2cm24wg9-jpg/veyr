import * as THREE from "three";
import { mergeGeometries } from "three/examples/jsm/utils/BufferGeometryUtils.js";
import { painted } from "../engine/kit";
import { loadModel } from "../engine/models";
import { tag } from "../engine/tag";
import type { Colliders } from "./collide";
import { CLAWS, CREEPERS, DOOR, FOOT, GROVE, WATCHPOST, within, type Spot } from "./warden-line";

/**
 * W10: the first sight of Bram's ground. Past the fork the wardens' old watch-post still has its lantern lit; that is the
 * last safe ground. Then the forest's roots have closed over the path in a door, with the axes of those who came to clear
 * it grown into the wood, and a ring of roots lies on the very circle where he wakes. Sap shows in their seams: dull from
 * the path, brighter as you come up, breathing slowly; the ring itself stirs. (Red on the ground still only ever means a blow.)
 *
 * Scenery and small colliders only. One draw call on every tier, plus the turned earth on Medium and High. Low is over its
 * budget here before this, so there it pays its way: while the door is near enough to draw, it draws the world's few embers
 * too, in the place of the call they had to themselves, and nothing small grows on the ground the roots have turned.
 */
export const WARDEN_KIT = "/models/over_prop_warden_a.glb";

const DEEP = 0.63; // how far the kit's roots run on below the ground (make_warden_kit.py)
const FAR = { low: 60, high: 120 };

/** 0 from the fork, 1 at the door: how awake the roots look. */
export const waking = (distance: number) => 1 - THREE.MathUtils.smoothstep(distance, 10, 27);

type Geo = THREE.BufferGeometry;
type Ground = (x: number, z: number) => number;

/** Plain position, normal, colour, and aLive: how much a point glows, how much of that breathes, how far it heaves. */
function living(g: Geo, glow = 0, breath = 0, heave: (i: number) => number = () => 0): Geo {
  const flat = g.index ? g.toNonIndexed() : g;
  for (const n of Object.keys(flat.attributes)) if (!["position", "normal", "color"].includes(n)) flat.deleteAttribute(n);
  const c = flat.getAttribute("color"), n = c.count;
  flat.setAttribute("color", new THREE.Float32BufferAttribute(Array.from({ length: n }, (_, i) => [c.getX(i), c.getY(i), c.getZ(i)]).flat(), 3));
  flat.setAttribute("aLive", new THREE.Float32BufferAttribute(Array.from({ length: n }, (_, i) => [glow, breath, heave(i)]).flat(), 3));
  return flat;
}

/** The roots along the ground: a ridge that follows the land, and a broken seam of sap along its top. */
function creeper({ pts: all, heave }: (typeof CREEPERS)[number], h: Ground, low: boolean): Geo[] {
  const pts = low ? all.filter((_, i) => i % 2 === 0) : all, across = low ? 2 : 4;
  const wood = { pos: [] as number[], col: [] as number[], lift: [] as number[] }, sap = { pos: [] as number[], col: [] as number[], lift: [] as number[] };
  const rows = pts.map((p, i) => {
    const a = pts[Math.max(0, i - 1)], b = pts[Math.min(pts.length - 1, i + 1)], d = Math.hypot(b.x - a.x, b.z - a.z) || 1;
    const nx = -(b.z - a.z) / d, nz = (b.x - a.x) / d;
    // across the ridge: into the earth, shoulder, crown, shoulder, into the earth
    return (low ? [[-1.25, -0.12], [0.1, 1.15], [1.3, -0.12]] : [[-1.25, -0.12], [-0.7, 0.62], [0.1, 1.15], [0.8, 0.55], [1.3, -0.12]]).map(([u, v]) => {
      const x = p.x + nx * u * p.r, z = p.z + nz * u * p.r;
      return [x, h(x, z) + v * p.r, z];
    });
  });
  const quad = (into: typeof wood, q: number[][], c: number[], lift: number) => {
    for (const k of [0, 1, 2, 2, 1, 3]) { into.pos.push(...q[k]); into.col.push(...c); into.lift.push(lift); }
  };
  const split = (i: number) => i >= 0 && i + 1 < rows.length && Math.sin(i * 2.3) > -0.35;
  const mid = across / 2;
  for (let i = 0; i + 1 < rows.length; i++) {
    const [a, b] = [rows[i], rows[i + 1]], shade = 0.8 + 0.3 * Math.sin(i * 2.9);
    for (let k = 0; k < across; k++) quad(wood, [a[k], a[k + 1], b[k], b[k + 1]], k === mid - 1 && Math.sin(i * 1.3) > 0.2 ? [0.13, 0.16, 0.055] : [0.14 * shade, 0.095 * shade, 0.07 * shade], heave);
    if (split(i)) {
      // from the crown a little way down either side, closing to a point where the split ends
      const lip = (row: number[][], side: number, open: boolean) => {
        const k = open ? (low ? 0.22 : 0.24) : 0.01, p = row[mid], q = row[mid + side];
        return [p[0] + (q[0] - p[0]) * k, p[1] + (q[1] - p[1]) * k + 0.015, p[2] + (q[2] - p[2]) * k];
      };
      quad(sap, [lip(a, -1, split(i - 1)), lip(a, 1, split(i - 1)), lip(b, -1, split(i + 1)), lip(b, 1, split(i + 1))], [1, 0.3, 0.035], heave);
    }
  }
  return [wood, sap].map((m, i) => {
    const g = new THREE.BufferGeometry();
    g.setAttribute("position", new THREE.Float32BufferAttribute(m.pos, 3));
    g.setAttribute("color", new THREE.Float32BufferAttribute(m.col, 3));
    g.computeVertexNormals();
    return living(g, i, i, (n) => m.lift[n]);
  });
}

function livingMaterial() {
  const uniforms = { uWake: { value: 0 }, uBreath: { value: 1 }, uTime: { value: 0 } };
  const mat = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.94, side: THREE.DoubleSide });
  mat.onBeforeCompile = (s) => {
    Object.assign(s.uniforms, uniforms);
    s.vertexShader = s.vertexShader
      .replace("#include <common>", "#include <common>\nattribute vec3 aLive; varying vec2 vLive; uniform float uWake; uniform float uTime;")
      .replace("#include <begin_vertex>", `#include <begin_vertex>
        vLive = aLive.xy;
        transformed.y += aLive.z * uWake * 0.09 * max(0.0, sin(uTime * 1.5 + position.x * 0.55 + position.z * 0.4));`);
    s.fragmentShader = s.fragmentShader
      .replace("#include <common>", "#include <common>\nvarying vec2 vLive; uniform float uBreath;")
      .replace("#include <emissivemap_fragment>", `#include <emissivemap_fragment>
        totalEmissiveRadiance += vColor.rgb * vLive.x * mix(1.0, uBreath, vLive.y);
        diffuseColor.rgb *= 1.0 - min(vLive.x, 1.0);`);
  };
  mat.customProgramCacheKey = () => "warden-living";
  return { mat, uniforms };
}

/** Turned earth and dead leaves inside the ring, over the grass (Medium and High). */
function turnedEarth(h: Ground) {
  const N = 48, rings = [0, 2.5, 5, 7, 8.2, 9.2], pos: number[] = [], col: number[] = [], idx: number[] = [];
  rings.forEach((r, j) => {
    for (let i = 0; i < N; i++) {
      const a = (i / N) * Math.PI * 2, x = GROVE.x + Math.cos(a) * r, z = GROVE.z + Math.sin(a) * r;
      const k = 0.75 + 0.25 * Math.sin(i * 5.3 + j * 2.1);
      pos.push(x, h(x, z) + 0.05, z);
      col.push(0.075 * k, 0.048 * k, 0.05 * k, [0, 0.25, 0.5, 0.75, 0.88, 0][j]);
      if (j) { const n = (i + 1) % N, q = (j - 1) * N; idx.push(q + i, q + n, q + N + i, q + N + i, q + n, q + N + n); }
    }
  });
  const g = new THREE.BufferGeometry();
  g.setAttribute("position", new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute("color", new THREE.Float32BufferAttribute(col, 4));
  g.setIndex(idx);
  g.computeVertexNormals();
  const m = tag(new THREE.Mesh(g, new THREE.MeshStandardMaterial({ vertexColors: true, transparent: true, depthWrite: false, roughness: 1, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2 })), "terrain", "over");
  m.name = "warden-earth";
  m.receiveShadow = true;
  return m;
}

/** Low: the same turned earth in the terrain's own colours. */
function stain(terrain: THREE.Mesh) {
  const p = terrain.geometry.getAttribute("position"), c = terrain.geometry.getAttribute("color") as THREE.BufferAttribute;
  for (let i = 0; i < p.count; i++) {
    const k = 0.82 * THREE.MathUtils.smoothstep(within(p.getX(i), p.getZ(i)), -0.8, 0.8);
    if (k > 0) c.setXYZ(i, THREE.MathUtils.lerp(c.getX(i), 0.07, k), THREE.MathUtils.lerp(c.getY(i), 0.045, k), THREE.MathUtils.lerp(c.getZ(i), 0.045, k));
  }
  c.needsUpdate = true;
}

export function buildWardenDoor(parent: THREE.Object3D, h: Ground, col: Colliders, quality: "low" | "medium" | "high") {
  const low = quality === "low";
  // asked before any collider of ours exists: what stands in the way of a tree or a stone stays out
  const claws = CLAWS.filter((p) => !low && !col.hit(p.x, p.z, 0.5)); // (none on Low)
  const local = (p: Spot, x: number, z: number) => ({ x: p.x + Math.cos(p.yaw) * x + Math.sin(p.yaw) * z, z: p.z - Math.sin(p.yaw) * x + Math.cos(p.yaw) * z });
  for (const u of [-1, 1]) {
    const q = local(DOOR, u * (FOOT + 0.15), 0);
    col.circle(q.x, q.z, 0.75);
  }
  for (const p of claws) col.circle(p.x, p.z, 0.35 * p.size);
  col.box(WATCHPOST.x, WATCHPOST.z, 2.7, 0.6, WATCHPOST.yaw);
  const stump = local(WATCHPOST, 2.35, 0.35), staff = local(WATCHPOST, -1.9, -0.35);
  col.circle(stump.x, stump.z, 0.6);
  col.circle(staff.x, staff.z, 0.2);

  const lod = new THREE.LOD();
  lod.name = "warden-door";
  lod.position.set(DOOR.x, h(DOOR.x, DOOR.z), DOOR.z);
  const here = (o?: THREE.Object3D) => { // a level holding something placed in world coordinates
    const g = new THREE.Group();
    g.position.copy(lod.position).negate();
    if (o) g.add(o);
    return new THREE.Group().add(g);
  };
  const near = here(), root = near.children[0];
  const terrain = parent.children.find((o) => o.name === "terrain") as THREE.Mesh | undefined;
  if (low && terrain) stain(terrain);
  else root.add(turnedEarth(h));

  void loadModel(WARDEN_KIT).then((t) => {
    const m = new THREE.Matrix4(), up = new THREE.Vector3(0, 1, 0);
    const place = (name: string, p: Spot, size = 1, sink = 0) =>
      (t.scene.getObjectByName(name) as THREE.Mesh).geometry.clone().applyMatrix4(m.compose(new THREE.Vector3(p.x, h(p.x, p.z) - DEEP * size - sink, p.z), new THREE.Quaternion().setFromAxisAngle(up, p.yaw), new THREE.Vector3(size, size, size)));
    const parts = [
      living(place("door", DOOR)), living(place("door_sap", DOOR), 1, 1),
      living(place("post", WATCHPOST)), living(place("post_lit", WATCHPOST), 2.4),
      ...claws.flatMap((p) => [living(place("claw", p, p.size, 0.1)), living(place("claw_sap", p, p.size, 0.1), 1, 1)]),
      ...CREEPERS.filter((_, i) => !low || i !== 1).flatMap((c) => creeper(c, h, low)), // Low: one strand to the ring
    ];
    // Low: the embers of the world's fires, all in one small mesh; copied in here, and the original shown when this is not
    const embers = low ? (parent.children.find((o) => o.name === "ember") as THREE.Mesh | undefined) : undefined;
    if (embers) {
      const { r, g, b } = (embers.material as THREE.MeshBasicMaterial).color, e = embers.geometry.clone();
      e.setAttribute("color", new THREE.Float32BufferAttribute(Array.from({ length: e.getAttribute("position").count }, () => [r, g, b]).flat(), 3));
      parts.push(living(e, 1));
    }
    const { mat, uniforms } = livingMaterial();
    const all = tag(new THREE.Mesh(mergeGeometries(parts)!, painted(mat)), "prop", "over");
    all.name = "warden-living";
    all.castShadow = all.receiveShadow = !low;
    all.onBeforeRender = (_r, _s, camera) => {
      const s = performance.now() / 1000, w = waking(Math.hypot(camera.position.x - DOOR.x, camera.position.z - DOOR.z));
      uniforms.uTime.value = s;
      uniforms.uWake.value = w;
      uniforms.uBreath.value = (low ? 0.7 : 1) * (0.2 + w * (0.85 + 0.35 * Math.sin(s * 1.5)));
    };
    root.add(all);
    lod.addLevel(near, 0);
    lod.addLevel(here(embers), low ? FAR.low : FAR.high);
    parent.add(lod);
  }, () => {}); // no kit: the forest stays as it was
}
