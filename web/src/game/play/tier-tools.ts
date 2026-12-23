import * as THREE from "three";
import { TIER_TOOLS, type ToolShape } from "./tier-tools.data.ts";

/** Drawn blade to +x like the picks, but an axe here faces +z in the hand. */
const AXES = new Set(["wpn_stone_hatchet"]);

/**
 * Each pick's own shape, and the stone hatchet's, in the hand, designed in Blender (tools/asset-pipeline/tier-tools.py) and
 * lofted here from the same parameters. weaponModel() flattens what is added into its one
 * vertex-coloured mesh, so a tool stays one draw.
 */
type Ring = [number, number, number][];

function rings([kind, , , sides, d]: ToolShape): Ring[] {
  if (kind === "s") {
    const z = d[0];
    return [0.44, 0.6].map((y) => [[-0.012, y, z - 0.005], [0.012, y, z - 0.005], [0.012, y, z + 0.005], [-0.012, y, z + 0.005]]);
  }
  if (kind === "t") {
    return Array.from({ length: d.length / 2 }, (_, k) =>
      Array.from({ length: sides }, (_, i): [number, number, number] => {
        const a = (2 * Math.PI * i) / sides, r = d[k * 2 + 1];
        return [r * Math.cos(a), d[k * 2], r * Math.sin(a)];
      }));
  }
  const path = Array.from({ length: d.length / 4 }, (_, k) => d.slice(k * 4, k * 4 + 4));
  return path.map(([x, y, h, depth], k) => {
    const a = path[Math.max(k - 1, 0)], b = path[Math.min(k + 1, path.length - 1)];
    const len = Math.hypot(b[0] - a[0], b[1] - a[1]) || 1;
    let ux = -(b[1] - a[1]) / len, uy = (b[0] - a[0]) / len;
    if (uy < 0) { ux = -ux; uy = -uy; }
    return [[x + ux * h, y + uy * h, 0], [x, y, depth], [x - ux * h, y - uy * h, 0], [x, y, -depth]];
  });
}

/** The rings skinned into a closed solid with cut facets, its faces turned outward. */
export function toolGeometry(shape: ToolShape): THREE.BufferGeometry {
  const r = rings(shape), n = r[0].length;
  const pos: number[] = [];
  const tri = (a: number[], b: number[], c: number[]) => pos.push(...a, ...b, ...c);
  for (let k = 0; k + 1 < r.length; k++)
    for (let i = 0; i < n; i++) {
      const j = (i + 1) % n;
      tri(r[k][i], r[k][j], r[k + 1][j]);
      tri(r[k][i], r[k + 1][j], r[k + 1][i]);
    }
  for (let i = 1; i + 1 < n; i++) {
    tri(r[0][0], r[0][i + 1], r[0][i]);
    tri(r[r.length - 1][0], r[r.length - 1][i], r[r.length - 1][i + 1]);
  }
  // a path running the other way winds the whole solid inward: a negative volume says so
  let volume = 0;
  const [a, b, c] = [new THREE.Vector3(), new THREE.Vector3(), new THREE.Vector3()];
  for (let i = 0; i < pos.length; i += 9) volume += a.fromArray(pos, i).dot(b.fromArray(pos, i + 3).cross(c.fromArray(pos, i + 6)));
  if (volume < 0)
    for (let i = 0; i < pos.length; i += 9)
      for (let q = 0; q < 3; q++) [pos[i + 3 + q], pos[i + 6 + q]] = [pos[i + 6 + q], pos[i + 3 + q]];
  const g = new THREE.BufferGeometry();
  g.setAttribute("position", new THREE.Float32BufferAttribute(pos, 3));
  g.computeVertexNormals();
  // the other held parts carry uvs; the merge wants every part alike
  g.setAttribute("uv", new THREE.Float32BufferAttribute(new Float32Array((pos.length / 3) * 2), 2));
  return g;
}

/** Adds the tool's parts to `g`; false when this id has no shape of its own here. */
export function addTierTool(g: THREE.Group, id: string): boolean {
  const shapes = TIER_TOOLS[id];
  if (!shapes) return false;
  for (const s of shapes) {
    const [, color, metal] = s;
    const m = new THREE.Mesh(toolGeometry(s), new THREE.MeshStandardMaterial({ color, metalness: metal ? 0.45 : 0, roughness: metal ? 0.45 : 0.85 }));
    if (AXES.has(id)) m.rotation.y = -Math.PI / 2;
    m.castShadow = true;
    g.add(m);
  }
  return true;
}
