import * as THREE from "three";
import { SILVER_COL } from "../engine/silver-armour.ts";

/** The Silver Kite Shield: a gold-rimmed kite with a violet face and a silver crescent, face on +z. */
export function silverShield(g: THREE.Group) {
  const part = (geo: THREE.BufferGeometry, color: number, y = 0, z = 0) => {
    const m = new THREE.Mesh(geo, new THREE.MeshPhongMaterial({ color, shininess: 70, specular: 0x555566 }));
    m.position.set(0, y, z);
    m.castShadow = true;
    g.add(m);
  };
  const slab = (pts: readonly (readonly [number, number])[], depth: number) =>
    new THREE.ExtrudeGeometry(new THREE.Shape(pts.map(([x, y]) => new THREE.Vector2(x, y))), { depth, bevelEnabled: false }).translate(0, 0, -depth / 2);
  const kite = (k: number) => [[-0.26, 0.24], [-0.14, 0.36], [0.14, 0.36], [0.26, 0.24], [0.18, -0.1], [0, -0.48], [-0.18, -0.1]].map(([x, y]) => [x * k, y * k] as const);
  part(slab(kite(1.08), 0.04), SILVER_COL.accent);
  part(slab(kite(0.97), 0.056), SILVER_COL.base);
  part(slab(kite(0.74), 0.068), SILVER_COL.trim);
  part(slab([[-0.14, 0.13], [-0.1, 0.02], [0, -0.03], [0.1, 0.02], [0.14, 0.13], [0.07, 0.06], [0, 0.045], [-0.07, 0.06]], 0.084), SILVER_COL.base);
  part(new THREE.OctahedronGeometry(0.05), SILVER_COL.accent, -0.13, 0.04);
}
