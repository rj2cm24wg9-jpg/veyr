// What Bram's two gifts (his maul, and the hatchet a smith hafts in his heartwood) share as held items: a small version
// built from plain numbers that is there at once, and a painted model that takes over above the Low tier.
import * as THREE from "three";

const flat = new THREE.MeshPhongMaterial({ vertexColors: true, flatShading: true, shininess: 18, specular: 0x222222 });

/** One mesh of flat facets: three corners a triangle, six numbers a corner (x y z in mm, then sRGB r g b), its foot on y = 0. */
export function facets(rows: readonly number[], name: string, grip: number) {
  const n = rows.length / 6;
  const at = new Float32Array(n * 3), tint = new Float32Array(n * 3);
  const c = new THREE.Color();
  for (let i = 0; i < n; i++) {
    const k = i * 6;
    at.set([rows[k] / 1000, rows[k + 1] / 1000 - grip, rows[k + 2] / 1000], i * 3);
    c.setRGB(rows[k + 3] / 255, rows[k + 4] / 255, rows[k + 5] / 255, THREE.SRGBColorSpace).toArray(tint, i * 3);
  }
  const geo = new THREE.BufferGeometry();
  geo.setAttribute("position", new THREE.BufferAttribute(at, 3));
  geo.setAttribute("color", new THREE.BufferAttribute(tint, 3));
  geo.computeVertexNormals();
  const m = new THREE.Mesh(geo, flat);
  m.name = name;
  m.castShadow = true;
  return m;
}

/** The item on the held-item frame (along +y from the grip), turned about it by `turn`. With a `url`, the painted model takes over once loaded. */
export function heldLook(stand: THREE.Mesh, grip: number, url: string | null, turn = 0): THREE.Group {
  const out = new THREE.Group();
  stand.rotation.y = turn;
  out.add(stand);
  if (!url) return out;
  // loaded on demand: gobkit.ts needs the browser, and the node tests build weapons too
  import("./gobkit").then((g) => g.loadGobkit(url)).then((t) => {
    const h = t.scene.clone(true);
    h.name = stand.name + "-full";
    h.traverse((o) => {
      const m = o as THREE.Mesh;
      if (!m.isMesh) return;
      m.geometry.userData.owner = "shared"; // one copy for every hand that holds one
      const mat = m.material as THREE.MeshStandardMaterial;
      mat.userData.owner = "shared";
      // carried on the shaded side of a hero, bark is a black lump under the trees: a little of its own colour keeps its shape
      mat.emissive.setScalar(1);
      mat.emissiveMap = mat.map;
      mat.emissiveIntensity = 0.16;
    });
    h.position.y -= grip;
    h.rotation.y = turn;
    out.remove(stand);
    stand.geometry.dispose();
    out.add(h);
  }, () => {}); // the small one stays
  return out;
}
