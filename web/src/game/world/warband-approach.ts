import * as THREE from "three";
import { mergeGeometries } from "three/examples/jsm/utils/BufferGeometryUtils.js";
import { painted, windyBaked } from "../engine/kit";
import { loadModel } from "../engine/models";
import { tag } from "../engine/tag";
import type { Colliders } from "./collide";
import { BONES, GATE, MARK, POST, STAKES, STAND, STANDARD, WATCH, lineNear, signed, type Spot } from "./warband-line";
import { makeWay, roomy, row, type Way } from "./make-way";
import { buildWardenDoor } from "./warden-door";
import { trodden } from "./toy-road-line";
import { barren } from "./warden-line";

/**
 * W10: the way in to the goblin stilt camp. A crossed-out finger-post at the fork, Edda's lantern-lit cutting stand on the
 * last safe ground, then the Warband's bone gate and stakes on the line where the camp starts to notice you, scorched
 * earth past it, and the Warlord's standard over the roofs. The gate's fires sink low and flare as you come up to them.
 *
 * Scenery and small colliders only: no spawn, drop, save or message changes, and every player in a realm sees the same.
 * Medium and High draw it in four calls (wood and bone, cloth, flame, ground). Low is already over its budget in this
 * forest, so there it has to pay its way: one call that takes over the forest's fire-stones, the scorch stained into the
 * terrain's own colours, and nothing at all from further than FAR. On every tier nothing grows on the burnt ground, which
 * gives back the triangles. Where a player has built, whatever would crowd it is gone, collider and all (make-way.ts).
 */
export const WARBAND_KIT = "/models/over_prop_warband_a.glb";

const FAR = { low: 62, high: 130 }; // Low: not from the shrine glade, 74 m off through the trees
const CELL = 2; // the terrain's own grid, so the scorched ground lies exactly on it
const GRID = { x: -112, z: -72 };

/** Terrain cells wholly or partly within `keep`, split the way engine/terrain.ts splits them, lifted a finger's width. */
function groundPatch(keep: (x: number, z: number) => boolean, h: (x: number, z: number) => number, depth: (x: number, z: number) => number, tone: number, box: [number, number, number, number]) {
  const pos: number[] = [], edge: number[] = [], tones: number[] = [], idx: number[] = [];
  const seen = new Map<string, number>();
  const vert = (i: number, j: number) => {
    const key = i + "," + j;
    let n = seen.get(key);
    if (n === undefined) {
      const x = GRID.x + i * CELL, z = GRID.z + j * CELL;
      seen.set(key, (n = seen.size));
      pos.push(x, h(x, z) + 0.035, z);
      edge.push(depth(x, z));
      tones.push(tone);
    }
    return n;
  };
  const [x0, x1, z0, z1] = box;
  for (let j = Math.floor((z0 - GRID.z) / CELL); j <= (z1 - GRID.z) / CELL; j++)
    for (let i = Math.floor((x0 - GRID.x) / CELL); i <= (x1 - GRID.x) / CELL; i++) {
      if (!keep(GRID.x + (i + 0.5) * CELL, GRID.z + (j + 0.5) * CELL)) continue;
      const a = vert(i, j), b = vert(i + 1, j), d = vert(i, j + 1), e = vert(i + 1, j + 1);
      idx.push(a, d, b, b, d, e);
    }
  const g = new THREE.BufferGeometry();
  g.setAttribute("position", new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute("aDepth", new THREE.Float32BufferAttribute(edge, 1));
  g.setAttribute("aTone", new THREE.Float32BufferAttribute(tones, 1));
  g.setIndex(idx);
  g.computeVertexNormals();
  return g;
}

/** Scorched earth (tone 0) with a broken ochre line on its very edge; sawdust and lantern light (tone 1). */
function groundMaterial() {
  const mat = new THREE.MeshStandardMaterial({ transparent: true, depthWrite: false, roughness: 1, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2 });
  mat.onBeforeCompile = (s) => {
    s.vertexShader = s.vertexShader
      .replace("#include <common>", "#include <common>\nattribute float aDepth; attribute float aTone; varying float vDepth; varying float vTone; varying vec2 vAt;")
      .replace("#include <begin_vertex>", "#include <begin_vertex>\nvDepth = aDepth; vTone = aTone; vAt = position.xz;");
    s.fragmentShader = s.fragmentShader
      .replace("#include <common>", `#include <common>
        varying float vDepth; varying float vTone; varying vec2 vAt;
        float wbHash(vec2 p) { return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }
        float wbNoise(vec2 p) { vec2 i = floor(p), f = fract(p); f = f * f * (3.0 - 2.0 * f);
          return mix(mix(wbHash(i), wbHash(i + vec2(1.0, 0.0)), f.x), mix(wbHash(i + vec2(0.0, 1.0)), wbHash(i + vec2(1.0, 1.0)), f.x), f.y); }`)
      .replace("#include <color_fragment>", `#include <color_fragment>
        {
          float broad = wbNoise(vAt * 0.55), fine = wbNoise(vAt * 3.1);
          float d = vDepth + (broad - 0.5) * 0.9 + (fine - 0.5) * 0.35;
          vec3 soot = mix(vec3(0.030, 0.024, 0.030), vec3(0.085, 0.055, 0.045), fine * broad);
          float ash = smoothstep(0.62, 0.8, wbNoise(vAt * 1.4 + 9.0)) * 0.35;
          soot = mix(soot, vec3(0.12, 0.105, 0.115), ash);
          float daub = smoothstep(0.0, 0.12, d) * (1.0 - smoothstep(0.5, 0.78, d)) * smoothstep(0.2, 0.5, wbNoise(vAt * 1.9 + 3.0));
          vec3 burnt = mix(soot, vec3(0.44, 0.055, 0.022), daub * 0.9);
          float burntA = smoothstep(-0.05, 0.3, d) * mix(0.92, 0.5, smoothstep(2.0, 9.0, d)) * (0.8 + 0.2 * broad);
          vec3 dust = mix(vec3(0.42, 0.27, 0.12), vec3(0.62, 0.43, 0.2), fine);
          float dustA = smoothstep(0.0, 1.8, d) * 0.62 * (0.55 + 0.45 * fine);
          diffuseColor.rgb = mix(burnt, dust, vTone);
          diffuseColor.a = mix(burntA, dustA, vTone);
        }`);
  };
  mat.customProgramCacheKey = () => "warband-ground";
  return mat;
}

const painting = (g: THREE.BufferGeometry, at: (x: number, y: number, z: number) => readonly number[]) => {
  const p = g.getAttribute("position");
  g.setAttribute("color", new THREE.Float32BufferAttribute(Array.from({ length: p.count }, (_, i) => [...at(p.getX(i), p.getY(i), p.getZ(i))]).flat(), 3));
  return g;
};

/** Three crossed tongues for additive drawing: hot at the heart, nothing at the rim. */
const RIM = [[0, -0.06], [0.42, 0.08], [0.55, 0.3], [0.36, 0.56], [0.2, 0.74], [0.07, 1.06], [-0.1, 0.7], [-0.34, 0.5], [-0.5, 0.27], [-0.38, 0.07]] as const;
function flame(x: number, y: number, z: number, w: number, tall: number) {
  const pos: number[] = [], col: number[] = [];
  for (let i = 0; i < 3; i++) {
    const a = (i / 3) * Math.PI + x, k = tall * (1 - i * 0.14), side = i % 2 ? -1 : 1;
    const at = ([u, v]: readonly [number, number]) => [x + Math.cos(a) * u * w * 2 * side, y + v * k, z + Math.sin(a) * u * w * 2 * side];
    RIM.forEach((p, j) => {
      pos.push(...at(p), ...at(RIM[(j + 1) % RIM.length]), ...at([0, 0.26]));
      col.push(0, 0, 0, 0, 0, 0, 1, 0.5, 0.13);
    });
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute("position", new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute("color", new THREE.Float32BufferAttribute(col, 3));
  return g;
}

/** Low's fire: one solid tongue in the same mesh as the wood. A colour over 1 shines by itself (see `shining`). */
function ember(x: number, y: number, z: number, w: number, tall: number) {
  const g = new THREE.ConeGeometry(w * 0.72, tall, 5, 2, true).toNonIndexed();
  g.deleteAttribute("uv");
  return painting(g.translate(x, y + tall / 2, z), (_x, v) => { const t = (v - y) / tall; return [2.6 - t, 1.75 - t * 1.4, 0.95 - t * 0.9]; });
}

/** Low's ochre daub: a broken strip along the line, solid, in the same mesh as the wood. */
function daub(h: (x: number, z: number) => number) {
  const pos: number[] = [];
  const line = lineNear(15);
  for (let i = 0; i + 1 < line.length; i++) {
    if (Math.sin(i * 2.7) > 0.72) continue; // worn through
    const quad = [line[i], line[i + 1]].map((p, k) => {
      const w = 0.2 + 0.09 * Math.sin((i + k) * 1.9);
      return [-0.02, 2 * w].map((d) => { const x = p.x - p.nx * d, z = p.z - p.nz * d; return [x, h(x, z) + 0.06, z]; });
    });
    const [[a, b], [c, d]] = quad;
    pos.push(...a, ...b, ...c, ...c, ...b, ...d);
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute("position", new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute("normal", new THREE.Float32BufferAttribute(pos.map((_, i) => (i % 3 === 1 ? 1 : 0)), 3));
  return painting(g, () => [0.36, 0.045, 0.02]);
}

const shining = (mat: THREE.MeshStandardMaterial) => {
  mat.onBeforeCompile = (s) => { s.fragmentShader = s.fragmentShader.replace("#include <emissivemap_fragment>", "#include <emissivemap_fragment>\ntotalEmissiveRadiance += max(vColor.rgb - 1.0, 0.0);"); };
  mat.customProgramCacheKey = () => "warband-low";
  return mat;
};

/** Stains the terrain's own vertex colours past the line (Low: no extra ground to draw). */
function stain(terrain: THREE.Mesh) {
  const p = terrain.geometry.getAttribute("position"), c = terrain.geometry.getAttribute("color") as THREE.BufferAttribute;
  for (let i = 0; i < p.count; i++) {
    const d = signed(p.getX(i), p.getZ(i));
    if (d < -0.6) continue;
    const k = 0.93 * THREE.MathUtils.smoothstep(d, -0.6, 0.6) * (1 - 0.25 * THREE.MathUtils.smoothstep(d, 3, 10));
    c.setXYZ(i, THREE.MathUtils.lerp(c.getX(i), 0.045, k), THREE.MathUtils.lerp(c.getY(i), 0.03, k), THREE.MathUtils.lerp(c.getZ(i), 0.032, k));
  }
  c.needsUpdate = true;
}

/**
 * Takes the ferns, tufts and grass past the line out of the forest's instanced plants. The scatter that owns a mesh goes on
 * setting `count` to all, half or a quarter of it by distance; it now gets that share of what is left.
 */
export function burn(world: THREE.Object3D, inside: (x: number, z: number) => boolean) {
  const m = new THREE.Matrix4();
  for (const o of world.children) {
    const mesh = o as THREE.InstancedMesh;
    if (!mesh.isInstancedMesh || mesh.userData.cat !== "foliage" || mesh.instanceColor) continue;
    if (!mesh.geometry.boundingBox) mesh.geometry.computeBoundingBox();
    if (mesh.geometry.boundingBox!.max.y > 1.6) continue; // a tree is not a tuft
    // Low gathers its ferns round the viewer (kit.ts, Gathered): it writes the near ones in afresh as you walk, then sets `count`
    if (mesh.instanceMatrix.usage === THREE.DynamicDrawUsage) {
      const at = mesh.instanceMatrix.array as Float32Array;
      let left = 0;
      const sift = (n: number) => {
        left = 0;
        for (let i = 0; i < n; i++) if (!inside(at[i * 16 + 12], at[i * 16 + 14])) at.copyWithin(left++ * 16, i * 16, i * 16 + 16);
      };
      sift(mesh.count);
      mesh.instanceMatrix.needsUpdate = true;
      Object.defineProperty(mesh, "count", { configurable: true, get: () => left, set: sift });
      continue;
    }
    const all = mesh.instanceMatrix.count, kept: THREE.Matrix4[] = [];
    for (let i = 0; i < all; i++) {
      mesh.getMatrixAt(i, m);
      if (!inside(m.elements[12], m.elements[14])) kept.push(m.clone());
    }
    if (kept.length === all) continue;
    kept.forEach((k, i) => mesh.setMatrixAt(i, k));
    mesh.instanceMatrix.needsUpdate = true;
    let share = mesh.count / all;
    Object.defineProperty(mesh, "count", { configurable: true, get: () => Math.ceil(kept.length * share), set: (n: number) => { share = Math.min(1, n / all); } });
  }
}

/** 0 far off, 1 at the gate: how high its fires stand. */
export const flare = (distance: number) => 1 - THREE.MathUtils.smoothstep(distance, 9, 24);

export function buildWarbandApproach(parent: THREE.Object3D, h: (x: number, z: number) => number, col: Colliders, quality: "low" | "medium" | "high") {
  const low = quality === "low";
  const lod = new THREE.LOD(); // drawn within FAR of the gate, not at all beyond
  lod.name = "warband-approach";
  lod.position.set(GATE.x, h(GATE.x, GATE.z), GATE.z);
  const root = new THREE.Group();
  root.position.copy(lod.position).negate(); // everything below is in world coordinates
  lod.addLevel(new THREE.Group().add(root), 0);
  lod.addLevel(new THREE.Object3D(), low ? FAR.low : FAR.high);
  parent.add(lod);
  burn(parent, (x, z) => signed(x, z) > -1 || Math.hypot(x - STAND.x, z - STAND.z) < 3.6 || barren(x, z, low ? 6.5 : 0) || trodden(x, z, low ? 32 : 0)); // once for all of it: it can only be done once
  const way = makeWay(parent);
  buildWardenDoor(parent, h, col, quality, way); // the other end of the walk: Bram's ground

  // what stands in the way of a tree or a rock stays out; asked before any of our own colliders exist
  const open = (p: Spot, r: number) => !col.hit(p.x, p.z, r);
  // (Low keeps the ones by the gate)
  const stakes = STAKES.filter((p) => open(p, 0.9) && (!low || Math.hypot(p.x - GATE.x, p.z - GATE.z) < 11));
  const bones = BONES.filter((p) => open(p, 0.3));
  const local = (p: Spot, x: number, z: number) => ({ x: p.x + Math.cos(p.yaw) * x + Math.sin(p.yaw) * z, z: p.z - Math.sin(p.yaw) * x + Math.cos(p.yaw) * z });
  const cord = local(STAND, 1.15, 0), posts = [-1, 1].map((u) => ({ ...local(GATE, u * POST, 0), r: 0.32 }));
  // the gate goes as one, from post to post; the standard is as wide as its cloth; the stand has its cordwood beside it
  const ways = {
    gate: [...roomy(...posts), ...row(posts[0], posts[1], 0.6)],
    stakes: (p: Spot) => roomy({ ...p, r: 0.5 }),
    mark: roomy({ ...MARK, r: 0.2 }),
    standard: [...roomy({ ...STANDARD, r: 0.45 }), ...row(local(STANDARD, -1.9, 0), local(STANDARD, 1.9, 0), 0.5)],
    stand: roomy({ ...STAND, r: 0.42 }, ...row(local(STAND, 0.8, 0), local(STAND, 1.5, 0), 0.62, 3)),
    bones: (p: Spot) => [{ x: p.x, z: p.z, r: 0.8 }],
  };
  const gated = way.solid(ways.gate), standing = way.solid(ways.stand);
  for (const q of posts) col.circle(q.x, q.z, q.r, gated);
  for (const p of stakes) col.circle(p.x, p.z, 0.5, way.solid(ways.stakes(p)));
  col.circle(MARK.x, MARK.z, 0.2, way.solid(ways.mark));
  col.circle(STANDARD.x, STANDARD.z, 0.45, way.solid(ways.standard));
  col.circle(STAND.x, STAND.z, 0.42, standing);
  col.box(cord.x, cord.z, 1.4, 1, STAND.yaw, standing);

  const terrain = parent.children.find((o) => o.name === "terrain") as THREE.Mesh | undefined;
  if (low && terrain) stain(terrain);
  else {
    const xs = WATCH.map((w) => w.x), zs = WATCH.map((w) => w.z), R = 19;
    const ground = tag(new THREE.Mesh(mergeGeometries([
      groundPatch((x, z) => signed(x, z) > -2.4, h, signed, 0, [Math.min(...xs) - R, Math.max(...xs) + R, Math.min(...zs) - R, Math.max(...zs) + R]),
      groundPatch((x, z) => Math.hypot(x - STAND.x, z - STAND.z) < 6, h, (x, z) => 3.6 - Math.hypot(x - STAND.x, z - STAND.z), 1, [STAND.x - 7, STAND.x + 7, STAND.z - 7, STAND.z + 7]),
    ])!, groundMaterial()), "terrain", "over");
    ground.name = "warband-ground";
    ground.receiveShadow = true;
    root.add(ground);
  }

  void loadModel(WARBAND_KIT).then((t) => {
    const part = (name: string) => (t.scene.getObjectByName(name) as THREE.Mesh).geometry;
    const m = new THREE.Matrix4();
    const place = (name: string, p: Spot, sink = 0) => {
      const g = part(name).clone();
      return g.applyMatrix4(m.makeRotationY(p.yaw).setPosition(p.x, h(p.x, p.z) - sink, p.z));
    };
    const cloth = (name: string, p: Spot, sink = 0) => {
      const g = place(name, p, sink), y = g.getAttribute("position");
      g.computeBoundingBox();
      const top = g.boundingBox!.max.y;
      g.setAttribute("aSway", new THREE.Float32BufferAttribute(Array.from({ length: y.count }, (_, i) => Math.min(1.4, (top - y.getY(i)) * 0.5)), 1));
      return g;
    };
    const fire = (p: Spot, sink: number, x: number, y: number, z: number, w: number, tall: number) => {
      const q = local(p, x, z);
      return (low ? ember : flame)(q.x, h(p.x, p.z) - sink + y, q.z, w, tall);
    };
    type Part = { g: THREE.BufferGeometry; way?: Way };
    const fires: Part[] = [
      { g: fire(GATE, 0.2, -POST, 2.05, 0.75, 0.3, 1.15), way: ways.gate }, { g: fire(GATE, 0.2, POST, 2.05, 0.75, 0.3, 1.15), way: ways.gate },
      { g: fire(STANDARD, 0.25, -1.35, 6.33, 0.12, 0.26, 0.9), way: ways.standard }, { g: fire(STANDARD, 0.25, 1.35, 6.33, 0.12, 0.26, 0.9), way: ways.standard },
      { g: fire(STAND, 0, -0.74, 1.54, 0.16, 0.07, 0.24), way: ways.stand },
    ];
    const built: Part[] = [
      { g: place("mark", MARK, 0.1), way: ways.mark }, { g: place("gate", GATE, 0.2), way: ways.gate }, { g: place("standard", STANDARD, 0.25), way: ways.standard }, { g: place("stand", STAND), way: ways.stand },
      ...stakes.map((p) => ({ g: place("stakes", p, 0.12), way: ways.stakes(p) })),
    ];
    const hung: Part[] = [{ g: cloth("mark_cloth", MARK, 0.1), way: ways.mark }, { g: cloth("gate_cloth", GATE, 0.2), way: ways.gate }, { g: cloth("standard_cloth", STANDARD, 0.25), way: ways.standard }];
    /** One geometry of them all, and what to call when it is drawn. */
    const merged = (parts: Part[]) => {
      const g = mergeGeometries(parts.map((q) => q.g))!;
      return { g, settle: way.settle(g, parts.map((q) => ({ count: q.g.getAttribute("position").count, way: q.way }))) };
    };
    if (low) {
      // one mesh, one call, and it takes the place of the forest's fire-stones, which had a call to themselves
      const stones = parent.children.find((o) => o.name === "stoneDark") as THREE.Mesh | undefined;
      const parts = [...built, ...hung, ...fires, { g: daub(h), way: "strand" as const }, ...(stones ? [{ g: painting(stones.geometry.clone(), () => [0.06, 0.055, 0.065]) }] : [])].map(({ g, way }: Part) => {
        const flat = g.index ? g.toNonIndexed() : g;
        for (const name of Object.keys(flat.attributes)) if (!["position", "normal", "color"].includes(name)) flat.deleteAttribute(name);
        const c = flat.getAttribute("color"); // three or four numbers, of whatever kind: make them alike
        return { g: painting(flat, ((i) => () => [c.getX(i), c.getY(i), c.getZ(i++)])(0)), way };
      });
      const low = merged(parts), all = tag(new THREE.Mesh(low.g, painted(shining(new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.95, side: THREE.DoubleSide })))), "prop", "over");
      all.name = "warband-low";
      all.onBeforeRender = low.settle;
      if (stones) parent.remove(stones);
      root.add(all);
      return;
    }
    const timber = merged([...built, ...bones.map((p) => ({ g: place("bones", p), way: ways.bones(p) }))]), hangings = merged(hung), burning = merged(fires);
    const wood = tag(new THREE.Mesh(timber.g, painted(new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.92 }))), "prop", "over");
    wood.name = "warband-wood";
    const rags = tag(new THREE.Mesh(hangings.g, painted(windyBaked(new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 1, side: THREE.DoubleSide }), 0.22))), "prop", "over");
    rags.name = "warband-cloth";
    wood.onBeforeRender = timber.settle;
    rags.onBeforeRender = hangings.settle;
    for (const o of [wood, rags]) o.castShadow = o.receiveShadow = true;
    const flames = tag(new THREE.Mesh(burning.g, new THREE.MeshBasicMaterial({ vertexColors: true, transparent: true, blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.DoubleSide })), "fx", "over");
    flames.name = "warband-flames";
    flames.onBeforeRender = (_r, _s, camera) => {
      burning.settle();
      const s = performance.now() / 1000;
      const near = flare(Math.hypot(camera.position.x - GATE.x, camera.position.z - GATE.z));
      (flames.material as THREE.MeshBasicMaterial).color.setScalar((0.55 + near * 1.05) * (0.88 + 0.12 * Math.sin(s * 11) * Math.sin(s * 7.3)));
    };
    root.add(wood, rags, flames);
  }, () => {}); // no kit: the ground still tells the story
}
