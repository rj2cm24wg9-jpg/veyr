/**
 * FORD-01: how high the water stands at a place, read from the water that is drawn (every surface is tagged "water",
 * engine/tag.ts), so creeks, marshes and pools need say nothing more about themselves. No water moves, so each surface
 * is read once.
 */
import * as THREE from "three";

/** Metres a side of the squares the triangles are sorted into. */
const CELL = 4;
type Tri = [ax: number, ay: number, az: number, bx: number, by: number, bz: number, cx: number, cy: number, cz: number];

export class Shallows {
  private seen = new WeakSet<THREE.Object3D>();
  private cells = new Map<string, Tri[]>();
  /** triangles too big to sort: a marsh is two of them */
  private wide: Tri[] = [];

  /** Takes in whatever water has been built under `root` since the last look. */
  survey(root: THREE.Object3D) {
    root.traverse((o) => {
      const mesh = o as THREE.Mesh;
      if (o.userData.cat !== "water" || !mesh.isMesh || this.seen.has(o)) return;
      this.seen.add(o);
      o.updateWorldMatrix(true, false);
      const pos = mesh.geometry.getAttribute("position");
      const idx = mesh.geometry.getIndex();
      const v = new THREE.Vector3();
      for (let i = 0; i + 2 < (idx ? idx.count : pos.count); i += 3) {
        const t = [0, 1, 2].flatMap((k) => v.fromBufferAttribute(pos, idx ? idx.getX(i + k) : i + k).applyMatrix4(o.matrixWorld).toArray()) as unknown as Tri;
        const [x0, x1, z0, z1] = [Math.min(t[0], t[3], t[6]), Math.max(t[0], t[3], t[6]), Math.min(t[2], t[5], t[8]), Math.max(t[2], t[5], t[8])].map((n) => Math.floor(n / CELL));
        if ((x1 - x0 + 1) * (z1 - z0 + 1) > 64) { this.wide.push(t); continue; }
        for (let x = x0; x <= x1; x++) for (let z = z0; z <= z1; z++) {
          const key = x + "," + z;
          const at = this.cells.get(key);
          if (at) at.push(t); else this.cells.set(key, [t]);
        }
      }
    });
  }

  /** Height of the water's face here; -Infinity where there is none. */
  at(x: number, z: number): number {
    let top = -Infinity;
    const near = this.cells.get(Math.floor(x / CELL) + "," + Math.floor(z / CELL));
    for (const list of near ? [near, this.wide] : [this.wide]) for (const [ax, ay, az, bx, by, bz, cx, cy, cz] of list) {
      const d = (bz - cz) * (ax - cx) + (cx - bx) * (az - cz);
      if (!d) continue;
      const u = ((bz - cz) * (x - cx) + (cx - bx) * (z - cz)) / d;
      const w = ((cz - az) * (x - cx) + (ax - cx) * (z - cz)) / d;
      if (u >= -1e-6 && w >= -1e-6 && u + w <= 1 + 1e-6) top = Math.max(top, u * ay + w * by + (1 - u - w) * cy);
    }
    return top;
  }
}
