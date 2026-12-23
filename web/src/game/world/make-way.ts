import * as THREE from "three";
import { BUILD } from "../systems/homestead";

/**
 * W10: what a player has built comes first. Homesteads can stand anywhere, and some stood beside the road before the
 * root and the toys came to it. This reads the pieces drawn in the world (homestead-view.ts) and says what they cover, so
 * that scenery there can go under the ground, collider and all, and come back when the piece is taken up again.
 */
type P = { x: number; z: number };
export type Disc = P & { r: number };
type Built = P & { c: number; s: number; hx: number; hz: number };

const DEPTH = { strand: 1.2, whole: 6 };
/** How a part of a merged mesh makes way: all of it when a build touches any of its discs, or a strand vertex by vertex, so that it dives under. */
export type Way = readonly Disc[] | "strand" | undefined;

/**
 * The room left between a build and anything solid of ours, or the solid thing goes: a player is 0.84 m across, so
 * nothing here can ever narrow a way past a homestead, or through its door, to less than they can walk.
 */
export const ROOM = 1;
/** The way of something solid. */
export const roomy = (...solid: readonly Disc[]): Disc[] => solid.map(({ x, z, r }) => ({ x, z, r: r + ROOM }));
/** Discs in a row from a to b: the span of an arch, or a box. */
export const row = (a: P, b: P, r: number, n = 7): Disc[] => Array.from({ length: n }, (_, i) => ({ x: a.x + ((b.x - a.x) * i) / (n - 1), z: a.z + ((b.z - a.z) * i) / (n - 1), r }));

export function makeWay(world: THREE.Object3D) {
  let home: THREE.Object3D | undefined, read = -1, built: Built[] = [];
  const m = new THREE.Matrix4();
  /** Changes whenever the homestead does. */
  const stamp = () => {
    home ??= world.children.find((o) => o.name === "Hearthfen homestead");
    let n = 0;
    if (home?.visible) for (const o of home.children) if ((o as THREE.InstancedMesh).isInstancedMesh) n += (o as THREE.InstancedMesh).instanceMatrix.version * 1000 + (o as THREE.InstancedMesh).count;
    return n;
  };
  const pieces = () => {
    const now = stamp();
    if (now === read) return built;
    read = now;
    built = [];
    if (now) for (const o of home!.children) {
      const mesh = o as THREE.InstancedMesh;
      if (!mesh.isInstancedMesh) continue;
      const edge = BUILD[mesh.name.replace("Homestead ", "")]?.footprint === "edge";
      for (let i = 0; i < mesh.count; i++) {
        mesh.getMatrixAt(i, m);
        const e = m.elements;
        built.push({ x: e[12], z: e[14], c: e[0], s: e[8], hx: 1, hz: edge ? 0.15 : 1 });
      }
    }
    return built;
  };
  /** Whether anything built comes within r of the point. */
  const covered = (x: number, z: number, r: number) => pieces().some((b) => {
    const dx = x - b.x, dz = z - b.z;
    return Math.hypot(Math.max(0, Math.abs(dx * b.c - dz * b.s) - b.hx), Math.max(0, Math.abs(dx * b.s + dz * b.c) - b.hz)) < r;
  });
  const taken = (way: readonly Disc[]) => way.some((d) => covered(d.x, d.z, d.r));
  return {
    covered,
    /** For a collider's `on`: solid while nothing is built there (asked again only when the homestead changes). */
    solid(way: readonly Disc[]) {
      let at = -1, yes = true;
      return () => {
        const now = stamp();
        if (now !== at) { at = now; yes = !taken(way); }
        return yes;
      };
    },
    /** For a mesh merged from `parts` in that order: call it each time the mesh is drawn. */
    settle(g: THREE.BufferGeometry, parts: readonly { count: number; way: Way }[]) {
      let at = 0, first: Float32Array | undefined;
      return () => {
        const now = stamp();
        if (now === at) return;
        at = now;
        const p = g.getAttribute("position") as THREE.BufferAttribute;
        first ??= (p.array as Float32Array).slice();
        let from = 0;
        for (const { count, way } of parts) {
          const gone = way && way !== "strand" && taken(way);
          if (way) for (let i = from; i < from + count; i++)
            p.setY(i, first[i * 3 + 1] - (gone ? DEPTH.whole : way === "strand" && covered(first[i * 3], first[i * 3 + 2], 0.6) ? DEPTH.strand : 0));
          from += count;
        }
        p.needsUpdate = true;
      };
    },
  };
}
