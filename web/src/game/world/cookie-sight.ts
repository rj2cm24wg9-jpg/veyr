import * as THREE from "three";
import { mergeGeometries } from "three/examples/jsm/utils/BufferGeometryUtils.js";
import { loadModel } from "../engine/models";
import { tag } from "../engine/tag";
import { ARCH, CARPET, DONE, GATE_POSTS, OPENING, PAW, cued, curtain, gateAt, lampsAt } from "../systems/cookieSight";
import { haloAt } from "../systems/bramRoad";
import type { Colliders } from "./collide";
import { LANTERN, PANES, halo, plain } from "./lantern-row";

/**
 * The toy theatre at the mouth of Cookie's courtyard and the lanterns at its far gate (systems/cookieSight.ts says when).
 * Seven draws at most, the same on every tier: no light, no shadow caster, no texture.
 */
const URL = "/models/castle_prop_cookiearch_a.glb";
const COLD = 0.1;
/** the arch's own lights, in its space: two wall lamps, and the button eyes over the arch and on each doorpost */
const LIT = [
  ...[-1, 1].map((s) => ({ x: s * 2.06, y: 3.35, z: 0.72, size: 0.8, red: false })),
  ...[-1, 1].map((s) => ({ x: s * 0.27, y: 5.16, z: 0.78, size: 0.42, red: true })),
  ...[-1, 1].map((s) => ({ x: s * 2.02, y: 1.65, z: 0.72, size: 0.45, red: true })),
];

export type CookieSight = {
  /** `here`: the player is in the castle; `down`: Cookie has fallen; `free`: nothing covers the view; `still`: no motion wanted */
  update: (dt: number, now: { here: boolean; down: boolean; free: boolean; still: boolean; z: number; eye: THREE.Vector3 }) => void;
  /** for the checks */
  state: () => { ready: boolean; curtain: number; lamps: number; gate: number[] };
};

export function buildCookieSight(parent: THREE.Object3D, exitGate: THREE.Object3D, flat: THREE.Material, col: Colliders, on: { part: () => void; lantern: (x: number, y: number, z: number) => void }): CookieSight {
  const root = new THREE.Group();
  root.name = "cookie-sight";
  parent.add(root);
  for (const p of GATE_POSTS) col.circle(p.x, p.z, 0.24);
  // everything here faces whoever comes up the passage
  const face = new THREE.Matrix4().makeRotationY(Math.PI);
  const put = (x: number, z: number, y = 0) => face.clone().setPosition(x, y, z);
  const mesh = (geo: THREE.BufferGeometry, mat: THREE.Material, name: string, to: THREE.Object3D = root) => {
    const m = new THREE.Mesh(geo, mat);
    m.name = name;
    m.receiveShadow = mat === flat;
    to.add(m);
    return m;
  };
  const glow = () => new THREE.MeshBasicMaterial({ vertexColors: true });
  let curtains: THREE.Mesh[] = [], lamps: THREE.Mesh | null = null, panes: THREE.Mesh | null = null, halos: THREE.InstancedMesh | null = null;
  const posts = GATE_POSTS.map((p) => put(p.x, p.z, -0.06));
  const lights = [
    ...LIT.map((l) => new THREE.Vector3(l.x, l.y, l.z).applyMatrix4(put(ARCH.x, ARCH.z))),
    ...posts.map((m) => new THREE.Vector3(0, PANES.y, PANES.z).applyMatrix4(m)),
  ];
  let since: number | null = null, caught: number | null = null, seen = false, calm = 0, drawn = "";
  const c = new THREE.Color();
  void Promise.all([loadModel(URL), loadModel(LANTERN)]).then(([own, road]) => {
    const parts = new Map<string, THREE.BufferGeometry>();
    for (const t of [own, road]) {
      t.scene.updateMatrixWorld(true);
      t.scene.traverse((o) => {
        const m = o as THREE.Mesh;
        if (!m.isMesh) return;
        const name = ["arch", "curtain", "runner", "pawed", "print", "post", "board"].find((n) => m.name.startsWith(n) || m.parent?.name.startsWith(n));
        parts.set(`${name}-${(m.material as THREE.Material).name}`, plain(m));
      });
    }
    const at = (name: string, m: THREE.Matrix4) => parts.get(name)!.clone().applyMatrix4(m);
    // the carpets run on from their near end, which is the model's far one
    const lay = (x: number, z: number) => new THREE.Matrix4().makeRotationY(Math.PI).setPosition(x, 0, z);
    mesh(mergeGeometries([at("arch-frame", put(ARCH.x, ARCH.z)), at("runner-frame", lay(CARPET.in.x, CARPET.in.z)), at("pawed-frame", lay(CARPET.out.x, CARPET.out.z)), ...posts.map((m) => at("post-frame", m))])!, flat, "cookie-sight-arch");
    curtains = [1, -1].map((s) => {
      const m = mesh(parts.get("curtain-frame")!, flat, "cookie-sight-curtain");
      m.position.set(ARCH.x + s * (OPENING + 0.08), 0, ARCH.z + 0.3);
      m.rotation.y = Math.PI;
      m.userData.side = s;
      return m;
    });
    lamps = mesh(at("arch-glow", put(ARCH.x, ARCH.z)), glow(), "cookie-sight-lamps");
    panes = mesh(mergeGeometries(posts.map((m) => at("post-glow", m)))!, glow(), "cookie-sight-panes");
    const paw = mesh(at("print-frame", face), flat, "cookie-sight-paw", exitGate);
    paw.position.set(0, PAW.y, PAW.z);
    halos = new THREE.InstancedMesh(halo(), new THREE.MeshBasicMaterial({ vertexColors: true, transparent: true, blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.DoubleSide, fog: false }), lights.length);
    halos.name = "cookie-sight-halos";
    lights.forEach((p, i) => halos!.setMatrixAt(i, new THREE.Matrix4().makeScale(LIT[i]?.size ?? 1, LIT[i]?.size ?? 1, LIT[i]?.size ?? 1).setPosition(p)));
    halos.computeBoundingSphere();
    root.add(halos);
    tag(root, "prop", "castle");
    tag(paw, "prop", "castle");
    drawn = "";
  }).catch((e) => console.warn("veyrmarch: Cookie's doorway failed to load", e));
  return {
    update(dt, now) {
      if (!now.here) {
        seen = false;
        since = caught = null;
        return;
      }
      const go = cued(since !== null, now.z, now.down);
      if (!seen) {
        // come back to a courtyard already won: it stands open, and its lanterns have been burning since
        seen = true;
        since = now.down ? DONE : null;
        caught = now.down ? DONE : null;
      }
      if (!go) since = null;
      else if (since === null) {
        if (halos) { since = now.still ? DONE : 0; on.part(); }
      } else since = Math.min(DONE, since + dt);
      calm = now.down && now.free ? calm + dt : 0;
      if (!now.down) caught = null;
      else if (caught === null) { if (halos && calm > 0.4) caught = now.still ? DONE : 0; }
      else if (caught < DONE) {
        const was = lights.slice(LIT.length).map((_, i) => gateAt(caught, i) > 0);
        caught = Math.min(DONE, caught + dt);
        lights.slice(LIT.length).forEach((p, i) => { if (!was[i] && gateAt(caught, i) > 0) on.lantern(p.x, p.y, p.z); });
      }
      if (!halos || !lamps || !panes) return;
      const near = lights.map((p) => haloAt(p.distanceTo(now.eye)));
      const k = `${since} ${caught} ${near.map((n) => n.toFixed(2)).join()}`;
      if (k === drawn) return;
      drawn = k;
      for (const m of curtains) m.scale.x = m.userData.side * curtain(since);
      const on1 = lampsAt(since);
      (lamps.material as THREE.MeshBasicMaterial).color.setScalar(COLD + (1.2 - COLD) * on1);
      // the two lanterns share a draw: as bright as the first of them
      (panes.material as THREE.MeshBasicMaterial).color.setScalar(COLD + (1.2 - COLD) * gateAt(caught, 0));
      lights.forEach((_, i) => {
        const l = LIT[i], b = (l ? on1 : gateAt(caught, i - LIT.length)) * near[i];
        halos!.setColorAt(i, l?.red ? c.setRGB(b * 1.2, b * 0.55, b * 0.4) : c.setScalar(b));
      });
      halos.instanceColor!.needsUpdate = true;
      halos.visible = on1 > 0 || caught !== null;
    },
    state: () => ({ ready: !!halos, curtain: curtain(since), lamps: lampsAt(since), gate: GATE_POSTS.map((_, i) => gateAt(caught, i)) }),
  };
}
