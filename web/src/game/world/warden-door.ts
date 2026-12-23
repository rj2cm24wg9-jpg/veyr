import * as THREE from "three";
import { mergeGeometries } from "three/examples/jsm/utils/BufferGeometryUtils.js";
import { painted } from "../engine/kit";
import { loadModel } from "../engine/models";
import { tag } from "../engine/tag";
import type { Colliders } from "./collide";
import { bramRest } from "./bram-rest";
import { makeWay, roomy, row } from "./make-way";
import { clawWay, toyRoad, type Part } from "./toy-road";
import { RUN_LENGTH, STIR, TOYS, TOY_S, leanOf } from "./toy-road-line";
import { CLAWS, CREEPERS, DOOR, FOOT, GROVE, TRAIL, TRAIL_SIZE, TRAIL_SUNK, WATCHPOST, within, type Spot } from "./warden-line";

/**
 * W10: the first sight of Bram's ground. Past the fork the wardens' old watch-post still has its lantern lit; that is the
 * last safe ground. Then the forest's roots have closed over the path in a door, with the axes of those who came to clear
 * it grown into the wood, and a ring of roots lies on the very circle where he wakes. Sap shows in their seams: dull from
 * the path, brighter as you come up, breathing slowly; the ring itself stirs. Once he is beaten it all lets go: the ring lies still, and the sap goes out
 * from his ground back along the road and moss closes the seams (bram-rest.ts). Then the miners' sign outside the door has its
 * lamp lit: the lift in the mine is free (shift-approach.ts). (Red on the ground still only ever means a blow.)
 *
 * Scenery and small colliders only. One draw call on every tier (the road from the castle is in it too), plus the turned earth on Medium and High. Low is over its
 * budget here before this, so there it pays its way: while the door is near enough to draw, it draws the world's few embers
 * too, in the place of the call they had to themselves, and nothing small grows on the ground the roots have turned.
 */
export const WARDEN_KIT = "/models/over_prop_warden_a.glb";
const SIGN = "/models/shared_shift_sign_a.glb"; // the mine's trail sign (shift-approach.ts)

const DEEP = 0.63; // how far the kit's roots run on below the ground (make_warden_kit.py)
const FAR = { low: 68, high: 120 }; // Low: as far as the castle door, because the road to it is in the same mesh

/** 0 from the fork, 1 at the door: how awake the roots look. */
export const waking = (distance: number) => 1 - THREE.MathUtils.smoothstep(distance, 10, 27);

type Geo = THREE.BufferGeometry;
type Ground = (x: number, z: number) => number;

/**
 * Plain position, normal, colour, and aLive: how much a point glows (below 0: only once Bram is beaten), how much of that breathes, how far it heaves, and
 * how many metres along the road's root it lies (0 for everything else, and below 0 the number of a toy; toy-road.ts).
 */
export function living(g: Geo, glow = 0, breath = 0, heave: (i: number) => number = () => 0, run: (i: number) => number = () => 0): Geo {
  const flat = g.index ? g.toNonIndexed() : g;
  for (const n of Object.keys(flat.attributes)) if (!["position", "normal", "color"].includes(n)) flat.deleteAttribute(n);
  const c = flat.getAttribute("color"), n = c.count;
  flat.setAttribute("color", new THREE.Float32BufferAttribute(Array.from({ length: n }, (_, i) => [c.getX(i), c.getY(i), c.getZ(i)]).flat(), 3));
  flat.setAttribute("aLive", new THREE.Float32BufferAttribute(Array.from({ length: n }, (_, i) => [glow, breath, heave(i), run(i)]).flat(), 4));
  return flat;
}

/** The roots along the ground: a ridge that follows the land, and a broken seam of sap along its top. */
export function creeper({ pts: all, heave }: { pts: readonly { x: number; z: number; r: number; s?: number }[]; heave: number }, h: Ground, low: boolean): Geo[] {
  const pts = low && all[0].s === undefined ? all.filter((_, i) => i % 2 === 0) : all, across = low ? 2 : 4;
  const bare = () => ({ pos: [] as number[], col: [] as number[], lift: [] as number[], run: [] as number[] }), wood = bare(), sap = bare();
  const rows = pts.map((p, i) => {
    const a = pts[Math.max(0, i - 1)], b = pts[Math.min(pts.length - 1, i + 1)], d = Math.hypot(b.x - a.x, b.z - a.z) || 1;
    const nx = -(b.z - a.z) / d, nz = (b.x - a.x) / d;
    // across the ridge: into the earth, shoulder, crown, shoulder, into the earth
    return (low ? [[-1.25, -0.12], [0.1, 1.15], [1.3, -0.12]] : [[-1.25, -0.12], [-0.7, 0.62], [0.1, 1.15], [0.8, 0.55], [1.3, -0.12]]).map(([u, v]) => {
      const x = p.x + nx * u * p.r, z = p.z + nz * u * p.r;
      return [x, h(x, z) + v * p.r, z];
    });
  });
  const quad = (into: typeof wood, q: number[][], c: number[], lift: number, i: number, c2 = c) => {
    for (const k of [0, 1, 2, 2, 1, 3]) { into.pos.push(...q[k]); into.col.push(...(k > 1 ? c2 : c)); into.lift.push(lift); into.run.push(pts[k > 1 ? i + 1 : i].s ?? 0); }
  };
  const road = pts[1].s !== undefined, wide = road ? (low ? 0.24 : 0.36) : low ? 0.22 : 0.24; // the road's seam is there to be followed: wider, and seldom broken
  const split = (i: number) => i >= 0 && i + 1 < rows.length && Math.sin(i * 2.3) > (road ? -0.85 : -0.35);
  const mid = across / 2;
  // the colour is the row's, so one length runs into the next; moss comes and goes on one shoulder
  const bark = (i: number, k: number) => {
    const shade = 0.85 + 0.22 * Math.sin(i * 1.9), moss = k === mid - 1 ? 0.7 * THREE.MathUtils.smoothstep(Math.sin(i * 0.9), -0.2, 0.9) : 0;
    return [0.14 * shade, 0.095 * shade, 0.07 * shade].map((v, n) => THREE.MathUtils.lerp(v, [0.12, 0.145, 0.055][n], moss));
  };
  for (let i = 0; i + 1 < rows.length; i++) {
    const [a, b] = [rows[i], rows[i + 1]];
    for (let k = 0; k < across; k++) quad(wood, [a[k], a[k + 1], b[k], b[k + 1]], bark(i, k), heave, i, bark(i + 1, k));
    if (split(i)) {
      // from the crown a little way down either side, closing to a point where the split ends
      const lip = (row: number[][], side: number, open: boolean) => {
        const k = open ? wide : 0.01, p = row[mid], q = row[mid + side];
        return [p[0] + (q[0] - p[0]) * k, p[1] + (q[1] - p[1]) * k + 0.015, p[2] + (q[2] - p[2]) * k];
      };
      const crown = (row: number[][]) => [row[mid][0], row[mid][1] + 0.02, row[mid][2]];
      const [a0, b0] = [split(i - 1), split(i + 1)], amber = [1, 0.3, 0.035];
      if (road) { // down from the crown on the side the road sees, and on the other where there is triangle to spare
        quad(sap, [lip(a, -1, a0), crown(a), lip(b, -1, b0), crown(b)], amber, heave, i);
        if (!low) quad(sap, [crown(a), lip(a, 1, a0), crown(b), lip(b, 1, b0)], amber, heave, i);
      } else quad(sap, [lip(a, -1, a0), lip(a, 1, a0), lip(b, -1, b0), lip(b, 1, b0)], amber, heave, i);
    }
  }
  return [wood, sap].map((m, i) => {
    const g = new THREE.BufferGeometry();
    g.setAttribute("position", new THREE.Float32BufferAttribute(m.pos, 3));
    g.setAttribute("color", new THREE.Float32BufferAttribute(m.col, 3));
    g.computeVertexNormals();
    return living(g, i, i, (n) => m.lift[n], (n) => m.run[n]);
  });
}

/** Low: leaves out the triangles nobody can see: those in the earth, the undersides of what lies near it, and slivers under `least` square metres. */
export function seen(g: Geo, h: Ground, least = 0): Geo {
  const p = g.getAttribute("position"), keep: number[] = [], [a, b, c, n] = [0, 1, 2, 3].map(() => new THREE.Vector3());
  for (let i = 0; i < p.count; i += 3) {
    a.fromBufferAttribute(p, i); b.fromBufferAttribute(p, i + 1); c.fromBufferAttribute(p, i + 2);
    const up = [a, b, c].map((v) => v.y - h(v.x, v.z));
    n.copy(b).sub(a).cross(c.clone().sub(a));
    if (n.length() / 2 < least) continue;
    n.normalize();
    if (Math.max(...up) > 0.03 && !(n.y < -0.6 && Math.min(...up) < 0.9)) keep.push(i, i + 1, i + 2);
  }
  const out = new THREE.BufferGeometry();
  for (const [name, attr] of Object.entries(g.attributes)) out.setAttribute(name, new THREE.Float32BufferAttribute(keep.flatMap((i) => Array.from({ length: attr.itemSize }, (_, k) => attr.getComponent(i, k))), attr.itemSize));
  return out;
}

/** Metres between two pulses of sap on the road's root, and how fast they run: a little quicker than a sprint, always towards Bram. */
export const PULSE = { gap: 22, speed: 9 } as const;
/** How far the pulse has run at a time of day: by the clock and not the page's age, so two players on the road see the same one pass. */
export const pulseAt = (ms: number) => ((ms / 1000) * PULSE.speed) % PULSE.gap;

/** How far the sap has gone out and the moss come in: at his ground first, then back along the road to the castle, `run` metres down it (0 off the road). */
const STILL = `float stillAt(float run) { return run > 0.0 ? smoothstep(0.0, 1.0, (uRest * ${(RUN_LENGTH + 14).toFixed(1)} - ${RUN_LENGTH.toFixed(1)} + run) / 14.0) : smoothstep(0.0, 0.3, uRest); }`;

export function livingMaterial(low: boolean, h: Ground = () => 0) {
  const uniforms = { uToy: { value: TOYS.map((p) => new THREE.Vector4(p.x, h(p.x, p.z), p.z, p.yaw)) }, uStir: { value: TOYS.map((_, i) => new THREE.Vector2(TOY_S[i], leanOf(i))) }, uWake: { value: 0 }, uBreath: { value: 1 }, uTime: { value: 0 }, uRun: { value: 0 }, uRest: { value: 0 } };
  const mat = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.94, side: THREE.DoubleSide });
  mat.onBeforeCompile = (s) => {
    Object.assign(s.uniforms, uniforms);
    s.vertexShader = s.vertexShader
      .replace("#include <common>", `#include <common>\nattribute vec4 aLive; varying vec2 vLive; varying float vRun; uniform float uWake; uniform float uTime; uniform float uRun; uniform float uRest; varying float vStir;\n#define TOYS ${TOYS.length}\nuniform vec4 uToy[TOYS]; uniform vec2 uStir[TOYS];\n` + STILL)
      .replace("#include <begin_vertex>", `#include <begin_vertex>
        vLive = aLive.xy; vRun = aLive.w; vStir = 0.0;
        if (aLive.w < -0.5) { // a toy: over onto its front edge, then its back one, so that it never goes into the ground
          int n = int(-aLive.w - 0.5); vec4 toy = uToy[n]; float past = mod(uRun - uStir[n].x, PULSE_GAP), awake = 1.0 - stillAt(uStir[n].x);
          float a = awake * uStir[n].y * exp(-past * ${STIR.fade}) * sin(past * ${STIR.beat});
          vec2 on = vec2(sin(toy.w), cos(toy.w)); vec3 d = transformed - toy.xyz;
          float along = dot(d.xz, on), foot = sign(a) * ${STIR.foot}, u = along - foot;
          transformed.xz += on * (foot + u * cos(a) + d.y * sin(a) - along);
          transformed.y += d.y * cos(a) - u * sin(a) - d.y;
          vStir = awake * exp(-past * 0.3) * smoothstep(0.0, 0.6, past) * (0.18 + 0.82 * exp(-max(d.y, 0.0) * 2.2)); // from the root, so from below
        }
        if (aLive.w > 0.0) { float b = mod(uRun - aLive.w, PULSE_GAP); transformed.y += 0.07 * exp(-b * b * 0.35) * (1.0 - stillAt(aLive.w)); }
        transformed.y += aLive.z * uWake * (1.0 - stillAt(0.0)) * 0.09 * max(0.0, sin(uTime * 1.5 + position.x * 0.55 + position.z * 0.4));`)
      .replace(/PULSE_GAP/g, PULSE.gap.toFixed(1));
    s.fragmentShader = s.fragmentShader
      .replace("#include <common>", "#include <common>\nvarying vec2 vLive; varying float vRun; varying float vStir; uniform float uBreath; uniform float uRun; uniform float uRest;\n" + STILL)
      .replace("#include <emissivemap_fragment>", `#include <emissivemap_fragment>
        // a bright head with a tail behind it, over a seam that never quite goes out
        float behind = mod(uRun - vRun, PULSE_GAP);
        float glow = vRun > 0.0 ? 0.35 + PULSE_PEAK * exp(-behind * 0.42) * smoothstep(0.0, 0.5, behind) : mix(1.0, uBreath, vLive.y);
        float still = vLive.y > 0.0 ? stillAt(vRun) : 0.0; // the watch-post's lantern burns on
        totalEmissiveRadiance += vLive.x < 0.0 ? vColor.rgb * -vLive.x * smoothstep(0.3, 0.6, uRest) : vColor.rgb * vLive.x * glow * (1.0 - still);
        totalEmissiveRadiance += (vColor.rgb * vec3(1.0, 0.36, 0.08) + vec3(0.05, 0.014, 0.002)) * vStir; // the sap going by, on its paint
        diffuseColor.rgb = mix(diffuseColor.rgb * (1.0 - min(abs(vLive.x), 1.0) * (vLive.x < 0.0 ? 0.9 : 1.0)), vec3(0.12, 0.16, 0.05) * (0.85 + 0.3 * sin(vRun * 1.7)), still);`)
      .replace("PULSE_PEAK", low ? "1.1" : "3.0").replace(/PULSE_GAP/g, PULSE.gap.toFixed(1));
  };
  mat.customProgramCacheKey = () => "warden-living" + low;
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

const REACH = 45;
/** Low: the triangles in order of how far they lie from the shrine, so that what is far off can be left out without a second draw. */
export function nearestFirst(g: Geo) {
  const p = g.getAttribute("position"), far: number[] = [];
  for (let i = 0; i < p.count; i += 3) far.push(Math.min(...[0, 1, 2].map((k) => Math.hypot(p.getX(i + k) - GROVE.x, p.getZ(i + k) - GROVE.z))));
  const order = far.map((_, i) => i).sort((a, b) => far[a] - far[b]);
  g.setIndex(order.flatMap((i) => [i * 3, i * 3 + 1, i * 3 + 2]));
  g.userData.far = order.map((i) => far[i]);
}
/** How many of its corners to draw from here: nothing within REACH of the eye is ever left out. */
export function reached(g: Geo, x: number, z: number) {
  const far = g.userData.far as number[], to = Math.hypot(x - GROVE.x, z - GROVE.z) + REACH;
  let a = 0, b = far.length;
  while (a < b) { const m = (a + b) >> 1; if (far[m] <= to) a = m + 1; else b = m; }
  return a * 3;
}

export function buildWardenDoor(parent: THREE.Object3D, h: Ground, col: Colliders, quality: "low" | "medium" | "high", way = makeWay(parent)) {
  const low = quality === "low";
  // asked before any collider of ours exists: what stands in the way of a tree or a stone stays out
  const claws = CLAWS.filter((p) => !low && !col.hit(p.x, p.z, 0.5)); // (none on Low)
  const local = (p: Spot, x: number, z: number) => ({ x: p.x + Math.cos(p.yaw) * x + Math.sin(p.yaw) * z, z: p.z - Math.sin(p.yaw) * x + Math.cos(p.yaw) * z });
  // where a player has built, all of this makes way (make-way.ts): the door as one, from foot to foot, and the post with its stump and staff
  const feet = [-1, 1].map((u) => ({ ...local(DOOR, u * (FOOT + 0.15), 0), r: 0.75 }));
  const arch = [...roomy(...feet), ...row(feet[0], feet[1], 0.6)], arched = way.solid(arch);
  for (const q of feet) col.circle(q.x, q.z, q.r, arched);
  const stump = local(WATCHPOST, 2.35, 0.35), staff = local(WATCHPOST, -1.9, -0.35);
  const post = roomy(...row(local(WATCHPOST, -1.15, 0), local(WATCHPOST, 1.15, 0), 0.36, 5), { ...stump, r: 0.6 }, { ...staff, r: 0.2 }), posted = way.solid(post);
  for (const p of claws) col.circle(p.x, p.z, 0.35 * p.size, way.solid(clawWay(p)));
  col.box(WATCHPOST.x, WATCHPOST.z, 2.7, 0.6, WATCHPOST.yaw, posted);
  col.circle(stump.x, stump.z, 0.6, posted);
  col.circle(staff.x, staff.z, 0.2, posted);

  const trail = roomy({ x: TRAIL.x, z: TRAIL.z, r: 0.15 });
  col.circle(TRAIL.x, TRAIL.z, 0.15, way.solid(trail));

  const road = toyRoad(h, col, low, way);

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

  void Promise.all([loadModel(WARDEN_KIT), road, loadModel(SIGN).catch(() => null)]).then(([t, toys, sign]) => {
    const m = new THREE.Matrix4(), up = new THREE.Vector3(0, 1, 0);
    const place = (name: string, p: Spot, size = 1, sink = 0) =>
      (t.scene.getObjectByName(name) as THREE.Mesh).geometry.clone().applyMatrix4(m.compose(new THREE.Vector3(p.x, h(p.x, p.z) - DEEP * size - sink, p.z), new THREE.Quaternion().setFromAxisAngle(up, p.yaw), new THREE.Vector3(size, size, size)));
    const parts: Part[] = [
      { g: living(place("door", DOOR)), way: arch }, { g: living(place("door_sap", DOOR), 1, 1), way: arch },
      { g: living(place("post", WATCHPOST)), way: post }, { g: living(place("post_lit", WATCHPOST), 2.4), way: post },
      ...claws.flatMap((p) => [living(place("claw", p, p.size, 0.1)), living(place("claw_sap", p, p.size, 0.1), 1, 1)].map((g) => ({ g, way: clawWay(p) }))),
      ...CREEPERS.filter((_, i) => !low || i !== 1).flatMap((c) => creeper(c, h, low)).map((g) => ({ g, way: "strand" as const })), // Low: one strand to the ring
      ...toys((name, p, size) => place(name, p, size, 0.1)),
    ];
    if (sign) for (const [name, glow] of [["sign", 0], ["sign_lamp", -2.6]] as const) {
      const g = (sign.scene.getObjectByName(name) as THREE.Mesh).geometry.clone();
      parts.push({ g: living(g.applyMatrix4(m.compose(new THREE.Vector3(TRAIL.x, h(TRAIL.x, TRAIL.z) - TRAIL_SUNK, TRAIL.z), new THREE.Quaternion().setFromAxisAngle(up, TRAIL.yaw), new THREE.Vector3().setScalar(TRAIL_SIZE))), glow), way: trail });
    }
    if (low) for (const part of parts) part.g = seen(part.g, h, part.way === "strand" ? 0 : 0.003);
    // Low: the embers of the world's fires, all in one small mesh; copied in here, and the original shown when this is not
    const embers = low ? (parent.children.find((o) => o.name === "ember") as THREE.Mesh | undefined) : undefined;
    if (embers) {
      const { r, g, b } = (embers.material as THREE.MeshBasicMaterial).color, e = embers.geometry.clone();
      e.setAttribute("color", new THREE.Float32BufferAttribute(Array.from({ length: e.getAttribute("position").count }, () => [r, g, b]).flat(), 3));
      parts.push({ g: living(e, 1) });
    }
    const { mat, uniforms } = livingMaterial(low, h), rest = bramRest(parent);
    const all = tag(new THREE.Mesh(mergeGeometries(parts.map((q) => q.g))!, painted(mat)), "prop", "over");
    all.name = "warden-living";
    all.castShadow = all.receiveShadow = !low;
    const settle = way.settle(all.geometry, parts.map((q) => ({ count: q.g.getAttribute("position").count, way: q.way })));
    if (low) nearestFirst(all.geometry);
    all.onBeforeRender = (_r, _s, camera) => {
      settle();
      if (low) all.geometry.setDrawRange(0, reached(all.geometry, camera.position.x, camera.position.z));
      const s = performance.now() / 1000, w = waking(Math.hypot(camera.position.x - DOOR.x, camera.position.z - DOOR.z));
      uniforms.uTime.value = s;
      uniforms.uRun.value = pulseAt(Date.now());
      uniforms.uRest.value = rest(s);
      uniforms.uWake.value = w;
      uniforms.uBreath.value = (low ? 0.7 : 1) * (0.2 + w * (0.85 + 0.35 * Math.sin(s * 1.5)));
    };
    root.add(all);
    lod.addLevel(near, 0);
    lod.addLevel(here(embers), low ? FAR.low : FAR.high);
    parent.add(lod);
  }, () => {}); // no kit: the forest stays as it was
}
