import * as THREE from "three";
import { BRONZE_COL } from "../engine/bronze-armour.ts";

/** The Bronze Round Shield: a domed disc with a green inner ring, a raised boss and rivets, face on +z. */
export function bronzeShield(g: THREE.Group) {
  const part = (geo: THREE.BufferGeometry, color: number, x = 0, y = 0, z = 0) => {
    const m = new THREE.Mesh(geo, new THREE.MeshPhongMaterial({ color, shininess: 60, specular: 0x444444 }));
    m.position.set(x, y, z);
    m.castShadow = true;
    g.add(m);
  };
  const disc = (r: number, depth: number) => new THREE.CylinderGeometry(r, r, depth, 14).rotateX(Math.PI / 2);
  part(disc(0.29, 0.045), BRONZE_COL.base);
  part(new THREE.TorusGeometry(0.29, 0.026, 4, 14), BRONZE_COL.accent);
  part(new THREE.TorusGeometry(0.16, 0.018, 3, 14), BRONZE_COL.trim, 0, 0, 0.024);
  part(new THREE.SphereGeometry(0.075, 8, 3, 0, Math.PI * 2, 0, Math.PI / 2).rotateX(Math.PI / 2), BRONZE_COL.accent, 0, 0, 0.02);
  for (let i = 0; i < 8; i++) {
    const t = (i / 8) * Math.PI * 2;
    part(new THREE.SphereGeometry(0.017, 4, 2), BRONZE_COL.accent, Math.cos(t) * 0.23, Math.sin(t) * 0.23, 0.026);
  }
}
