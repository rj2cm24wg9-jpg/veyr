import * as THREE from "three";
import { loadModel } from "../engine/models";
import { haloAt } from "../systems/bramRoad";

/**
 * Lantern posts along a road: three draws however many there are, because only the nearest few are ever drawn. No light, no
 * shadow caster, no texture. Each has its own brightness, and may turn green.
 */
export const LANTERN = "/models/over_prop_bramlantern_a.glb";
/** the middle of the panes, from the foot of the post, in the model's own space */
export const PANES = { y: 1.92, z: 0.86 };
const COLD = 0.07, WHITE = new THREE.Color(1, 1, 1);
/** what turns the panes' own amber, and the halo's, to the green of new leaves */
const GREEN = { pane: new THREE.Color(0.42, 1.12, 1.15), halo: new THREE.Color(0.3, 1.55, 2.1) };

export function plain(m: THREE.Mesh): THREE.BufferGeometry {
  const geo = new THREE.BufferGeometry(), n = m.geometry.attributes.position.count;
  for (const k of ["position", "normal", "color"]) { // unpacked: the model is quantised, each part to its own range
    const from = m.geometry.attributes[k], a = new Float32Array(n * 3);
    for (let i = 0; i < n; i++) a.set([from.getX(i), from.getY(i), from.getZ(i)], i * 3);
    geo.setAttribute(k, new THREE.BufferAttribute(a, 3));
  }
  if (m.geometry.index) geo.setIndex(Array.from(m.geometry.index.array));
  return geo.applyMatrix4(m.matrixWorld);
}

/** Every part of a model by its object's name and its material's: "board-glow". */
export async function partsOf(url: string): Promise<Map<string, THREE.BufferGeometry>> {
  const t = await loadModel(url), parts = new Map<string, THREE.BufferGeometry>();
  t.scene.updateMatrixWorld(true);
  const names = new Set(t.scene.children.flatMap((o) => [o, ...o.children]).map((o) => o.name).filter(Boolean));
  t.scene.traverse((o) => {
    const m = o as THREE.Mesh;
    if (!m.isMesh) return;
    const own = [m.parent?.name, m.name].find((n) => n && names.has(n) && n !== "Scene") ?? m.name;
    parts.set(`${own.replace(/_\d+$/, "")}-${(m.material as THREE.Material).name}`, plain(m));
  });
  return parts;
}

/** Three crossed discs, bright in the middle and gone at the rim: a halo from any side. */
export function halo(): THREE.BufferGeometry {
  const pos: number[] = [], col: number[] = [], N = 14, R = 0.85;
  for (let k = 0; k < 3; k++) {
    const c = Math.cos((k * Math.PI) / 3), s = Math.sin((k * Math.PI) / 3);
    for (let i = 0; i < N; i++) {
      const a = (i / N) * Math.PI * 2, b = ((i + 1) / N) * Math.PI * 2;
      pos.push(0, 0, 0, Math.cos(a) * R * c, Math.sin(a) * R, Math.cos(a) * R * s, Math.cos(b) * R * c, Math.sin(b) * R, Math.cos(b) * R * s);
      col.push(0.5, 0.24, 0.07, 0, 0, 0, 0, 0, 0);
    }
  }
  return new THREE.BufferGeometry().setAttribute("position", new THREE.Float32BufferAttribute(pos, 3)).setAttribute("color", new THREE.Float32BufferAttribute(col, 3));
}
export const glowing = () => new THREE.MeshBasicMaterial({ vertexColors: true, transparent: true, blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.DoubleSide, fog: false });

export class LanternRow {
  /** the middle of each one's panes */
  readonly pane: THREE.Vector3[];
  ready = false;
  private meshes: THREE.InstancedMesh[] = [];
  private drawn: number[] = [];
  private from = new THREE.Vector2(Infinity, 0);
  private last = "";
  private c = new THREE.Color();

  constructor(private root: THREE.Object3D, flat: THREE.Material, private at: THREE.Matrix4[], private name: string, private most: number, parts: Promise<Map<string, THREE.BufferGeometry>>, then: () => void = () => {}) {
    this.pane = at.map((m) => new THREE.Vector3(0, PANES.y, PANES.z).applyMatrix4(m));
    void parts.then((p) => {
      const make = (geo: THREE.BufferGeometry, mat: THREE.Material, what: string) => {
        const m = new THREE.InstancedMesh(geo, mat, Math.min(this.most, at.length));
        m.name = `${this.name}-${what}`;
        root.add(m);
        return m;
      };
      this.meshes = [make(p.get("post-frame")!, flat, "posts"), make(p.get("post-glow")!, new THREE.MeshBasicMaterial({ vertexColors: true }), "panes"), make(halo(), glowing(), "halo")];
      this.meshes[0].receiveShadow = true;
      this.ready = true;
      then();
    }, () => {});
  }

  /** The nearest few, chosen again when the player has moved on a little. */
  private choose(x: number, z: number) {
    if (Math.hypot(this.from.x - x, this.from.y - z) < 3) return;
    this.from.set(x, z);
    const far = this.pane.map((p) => Math.hypot(p.x - x, p.z - z));
    const next = far.map((_, i) => i).sort((a, b) => far[a] - far[b]).slice(0, this.most).sort((a, b) => a - b);
    if (next.join() === this.drawn.join()) return;
    this.drawn = next;
    this.last = "";
    const m = new THREE.Matrix4();
    next.forEach((i, k) => {
      this.meshes[0].setMatrixAt(k, this.at[i]);
      this.meshes[1].setMatrixAt(k, this.at[i]);
      this.meshes[2].setMatrixAt(k, m.makeTranslation(this.pane[i].x, this.pane[i].y, this.pane[i].z));
    });
    for (const mesh of this.meshes) {
      mesh.instanceMatrix.needsUpdate = true;
      mesh.computeBoundingSphere();
    }
  }

  /** `level`: how bright each burns; `green`: how far it has turned. */
  update(x: number, z: number, eye: THREE.Vector3, level: (i: number) => number, green: (i: number) => number = () => 0) {
    if (!this.ready || !this.root.visible) return;
    this.choose(x, z);
    const [, panes, glow] = this.meshes;
    const now = this.drawn.map((i) => [level(i), green(i), haloAt(this.pane[i].distanceTo(eye))]);
    const key = now.map((v) => v.map((n) => n.toFixed(2)).join()).join(" ");
    if (key === this.last) return;
    this.last = key;
    now.forEach(([k, g, near], n) => {
      panes.setColorAt(n, this.c.lerpColors(WHITE, GREEN.pane, g).multiplyScalar(COLD + (1.25 - COLD) * k));
      glow.setColorAt(n, this.c.lerpColors(WHITE, GREEN.halo, g).multiplyScalar(k * near));
    });
    panes.instanceColor!.needsUpdate = glow.instanceColor!.needsUpdate = true;
    glow.visible = now.some(([k]) => k > 0);
  }
}
