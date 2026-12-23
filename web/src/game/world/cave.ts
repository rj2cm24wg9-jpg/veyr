import * as THREE from "three";
import { surface } from "../engine/surface.ts";
import { fbm } from "../engine/noise";
import { groundy, splatOf } from "../engine/ground";
import { painted } from "../engine/kit";
import { tag } from "../engine/tag";
import { vault, wallDistanceField } from "./caveField.ts";

/**
 * A cave as two surfaces over one walkable mask: a floor, and a roof that domes up from the
 * walls. Where the mask ends the roof comes down through the floor, so walls, alcoves, narrow
 * squeezes and big chambers all fall out of one rule: the further from a wall, the higher the roof.
 *
 * Caves are dark and the light pool is small, so the light that lives in the rock (lamps,
 * crystals, glowing ore) is baked into a per-vertex `bake` colour and added as self-light.
 * It costs nothing per frame and reads the same on Low as on High.
 */

export type CaveLight = { x: number; y: number; z: number; color: number; reach: number; power: number };

export type CaveSpec = {
  /** world x of the zone's local origin */
  ox: number;
  bounds: { minX: number; maxX: number; minZ: number; maxZ: number };
  /** grid spacing in metres */
  step?: number;
  /** walkable, in local coordinates */
  inside: (x: number, z: number) => boolean;
  floor: (x: number, z: number) => number;
  /** the most headroom the rock allows here (a chamber is taller than a tunnel) */
  headroom: (x: number, z: number) => number;
  /** rock colour by depth into the cave (local z) */
  rock: (x: number, z: number) => THREE.Color;
  lights: CaveLight[];
  seed?: number;
};

export type CaveShell = {
  floorMesh: THREE.Mesh;
  roofMesh: THREE.Mesh;
  /** distance to the nearest wall in metres: positive inside, negative in the rock (local coordinates) */
  wallDist: (x: number, z: number) => number;
  /** roof height at a local point (world y) */
  roofAt: (x: number, z: number) => number;
  /** baked light at a world-space point: what dressing placed there should glow with */
  lightAt: (x: number, y: number, z: number, out: THREE.Color) => THREE.Color;
};

/** Self-light from the baked `bake` attribute: rock near a lamp or a crystal carries that light itself. */
export function selfLit<T extends THREE.Material>(mat: T): T {
  const prev = mat.onBeforeCompile;
  const prevKey = mat.customProgramCacheKey;
  mat.onBeforeCompile = (shader, renderer) => {
    prev?.call(mat, shader, renderer);
    shader.vertexShader = shader.vertexShader
      .replace("#include <common>", "#include <common>\nattribute vec3 bake;\nvarying vec3 vBake;")
      .replace("#include <begin_vertex>", "#include <begin_vertex>\nvBake = bake;");
    shader.fragmentShader = shader.fragmentShader
      .replace("#include <common>", "#include <common>\nvarying vec3 vBake;")
      .replace("#include <emissivemap_fragment>", "#include <emissivemap_fragment>\ntotalEmissiveRadiance += diffuseColor.rgb * vBake;");
  };
  mat.customProgramCacheKey = () => `${prevKey ? prevKey.call(mat) : ""}|selflit`;
  return mat;
}

/** The dimmest any cave rock gets: enough to read a silhouette, never enough to look lit. */
const GLOOM = new THREE.Color(0.2, 0.19, 0.26);

export function buildCaveShell(spec: CaveSpec): CaveShell {
  const step = spec.step ?? 0.75, B = spec.bounds, pad = 3, seed = spec.seed ?? 1;
  const x0 = B.minX - pad, z0 = B.minZ - pad;
  const nx = Math.ceil((B.maxX - B.minX + pad * 2) / step) + 1;
  const nz = Math.ceil((B.maxZ - B.minZ + pad * 2) / step) + 1;
  const dist = wallDistanceField(nx, nz, step, (i, j) => spec.inside(x0 + i * step, z0 + j * step));
  const sampleD = (x: number, z: number) => {
    const fx = Math.max(0, Math.min(nx - 1.001, (x - x0) / step)), fz = Math.max(0, Math.min(nz - 1.001, (z - z0) / step));
    const i = Math.floor(fx), j = Math.floor(fz), u = fx - i, v = fz - j;
    const a = dist[j * nx + i], b = dist[j * nx + i + 1], c = dist[(j + 1) * nx + i], d = dist[(j + 1) * nx + i + 1];
    return a + (b - a) * u + (c - a) * v + (a - b - c + d) * u * v;
  };
  const roofLocal = (x: number, z: number) => {
    const d = sampleD(x, z);
    const lumpy = (fbm(x * 0.21 + seed, z * 0.21 - seed, 3) - 0.5) * 1.5 + (fbm(x * 0.9 + 7, z * 0.9, 2) - 0.5) * 0.45;
    const h = vault(d, spec.headroom(x, z));
    return spec.floor(x, z) + h + lumpy * Math.max(0, Math.min(1, (h - 1.2) / 2.5));
  };

  const col = new THREE.Color(), lc = new THREE.Color();
  const lightAt = (wx: number, wy: number, wz: number, out: THREE.Color) => {
    out.copy(GLOOM);
    for (const l of spec.lights) {
      const dd = Math.hypot(wx - l.x, wy - l.y, wz - l.z);
      if (dd >= l.reach) continue;
      const k = 1 - dd / l.reach;
      out.add(lc.setHex(l.color).multiplyScalar(l.power * k * k / (1 + dd * dd * 0.06)));
    }
    return out;
  };

  const build = (roof: boolean) => {
    const pos: number[] = [], color: number[] = [], bake: number[] = [], splat: number[] = [];
    const P = (i: number, j: number): [number, number, number] => {
      const lx = x0 + i * step, lz = z0 + j * step;
      // the grid is shaken so walls are not ruled on graph paper
      const jx = (fbm(lx * 0.7 + 31 + seed, lz * 0.7, 2) - 0.5) * step * 0.7, jz = (fbm(lx * 0.7, lz * 0.7 + 47 + seed, 2) - 0.5) * step * 0.7;
      const x = lx + (roof ? jx : 0), z = lz + (roof ? jz : 0);
      const y = roof ? roofLocal(x, z) : spec.floor(x, z) + (fbm(x * 0.8, z * 0.8 + 5, 2) - 0.5) * 0.07;
      return [x, y, z];
    };
    const light = new THREE.Color();
    const vert = (p: [number, number, number]) => {
      pos.push(spec.ox + p[0], p[1], p[2]);
      col.copy(spec.rock(p[0], p[2]));
      const rise = p[1] - spec.floor(p[0], p[2]);
      // strata: bands in the wall, damp and dark near the floor line
      const band = 0.84 + 0.2 * Math.sin(rise * 2.6 + fbm(p[0] * 0.3, p[2] * 0.3, 2) * 5) + (fbm(p[0] * 1.7, p[2] * 1.7 + rise, 2) - 0.5) * 0.3;
      col.multiplyScalar(roof ? band * (0.72 + 0.28 * Math.min(1, rise / 2)) : 0.92 + (fbm(p[0] * 0.5 + 3, p[2] * 0.5, 3) - 0.5) * 0.4);
      color.push(col.r, col.g, col.b);
      lightAt(spec.ox + p[0], p[1], p[2], light);
      bake.push(light.r, light.g, light.b);
      if (!roof) splat.push(...splatOf(0.4, 0.4, 0.4, 0, fbm(p[0] * 0.35, p[2] * 0.35 + 9, 3) > 0.52 ? 1 : 0.15));
    };
    for (let j = 0; j < nz - 1; j++) for (let i = 0; i < nx - 1; i++) {
      const dmax = Math.max(dist[j * nx + i], dist[j * nx + i + 1], dist[(j + 1) * nx + i], dist[(j + 1) * nx + i + 1]);
      if (dmax < (roof ? -1.7 : -1.2)) continue;
      const a = P(i, j), b = P(i + 1, j), c = P(i, j + 1), d = P(i + 1, j + 1);
      // floor faces up, roof faces down into the cave
      for (const p of roof ? [a, b, c, b, d, c] : [a, c, b, b, c, d]) vert(p);
    }
    const geo = new THREE.BufferGeometry();
    geo.setAttribute("position", new THREE.Float32BufferAttribute(pos, 3));
    geo.setAttribute("color", new THREE.Float32BufferAttribute(color, 3));
    geo.setAttribute("bake", new THREE.Float32BufferAttribute(bake, 3));
    if (!roof) geo.setAttribute("splat", new THREE.Float32BufferAttribute(splat, 3));
    geo.computeVertexNormals();
    const base = surface({ vertexColors: true, flatShading: roof });
    const mat = roof ? selfLit(painted(base, 0.7)) : selfLit(groundy(painted(base, 0.6), 1.2));
    const mesh = tag(new THREE.Mesh(geo, mat), "terrain");
    mesh.name = roof ? "cave-roof" : "cave-floor";
    mesh.receiveShadow = true;
    return mesh;
  };

  return { floorMesh: build(false), roofMesh: build(true), wallDist: sampleD, roofAt: roofLocal, lightAt };
}
