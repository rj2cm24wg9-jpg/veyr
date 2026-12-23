// Bram's Thorn Maul as it looks in a hand, on a back and in Bram's own grip. Looks only: the item, its numbers and
// its saves are untouched. weapons.ts asks for it (scripts/thorn-maul/seam.mjs holds the exact lines).
import * as THREE from "three";
import { THORN_MAUL_LOW } from "./thorn-maul-low.ts";

export const THORN_MAUL_URL = "/models/shared_weapon_maul_thorn.glb";
/** The hand closes on the haft this far above its foot (metres). */
const GRIP = 0.2;

const bark = new THREE.MeshPhongMaterial({ vertexColors: true, flatShading: true, shininess: 18, specular: 0x222222 });

/** The small one: there at once, with no download, and no heavier than the plain mace that stood in for the maul. */
function small() {
  const n = THORN_MAUL_LOW.length / 6;
  const at = new Float32Array(n * 3), tint = new Float32Array(n * 3);
  const c = new THREE.Color();
  for (let i = 0; i < n; i++) {
    const [x, y, z, r, g, b] = THORN_MAUL_LOW.slice(i * 6, i * 6 + 6);
    at.set([x / 1000, y / 1000 - GRIP, z / 1000], i * 3);
    c.setRGB(r / 255, g / 255, b / 255, THREE.SRGBColorSpace).toArray(tint, i * 3);
  }
  const geo = new THREE.BufferGeometry();
  geo.setAttribute("position", new THREE.BufferAttribute(at, 3));
  geo.setAttribute("color", new THREE.BufferAttribute(tint, 3));
  geo.computeVertexNormals();
  const m = new THREE.Mesh(geo, bark);
  m.name = "thorn-maul";
  m.castShadow = true;
  return m;
}

/** The maul on the held-item frame (along +y from the grip). With `full`, the painted model takes over once loaded. */
export function thornMaul(full: boolean): THREE.Group {
  const out = new THREE.Group();
  const stand = small();
  out.add(stand);
  if (!full) return out;
  // loaded on demand: gobkit.ts needs the browser, and the node tests build weapons too
  import("./gobkit").then((g) => g.loadGobkit(THORN_MAUL_URL)).then((t) => {
    const h = t.scene.clone(true);
    h.name = "thorn-maul-full";
    h.traverse((o) => {
      const m = o as THREE.Mesh;
      if (!m.isMesh) return;
      m.geometry.userData.owner = "shared"; // one copy for every hand that holds one
      const mat = m.material as THREE.MeshStandardMaterial;
      mat.userData.owner = "shared";
      // bark carried on the shaded side of a hero is a black lump under the trees: a little of its own colour keeps it a maul
      mat.emissive.setScalar(1);
      mat.emissiveMap = mat.map;
      mat.emissiveIntensity = 0.16;
    });
    h.position.y -= GRIP;
    out.remove(stand);
    stand.geometry.dispose();
    out.add(h);
  }, () => {}); // the small one stays
  return out;
}
