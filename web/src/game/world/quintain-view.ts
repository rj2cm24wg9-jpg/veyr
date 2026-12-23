import * as THREE from "three";
import { mergeGeometries } from "three/addons/utils/BufferGeometryUtils.js";
import { tag } from "../engine/tag";
import { loadModel } from "../engine/models";
import { piecePoint, pieceKey, type Homestead, type Piece } from "../systems/homestead";
import { restingQuintain, type Quintain } from "../systems/quintain";
import type { createHomesteadView } from "./homestead-view";

const MODEL = "/models/shared_prop_quintain_a.glb";
const MOST = 16;
export type StandingQuintain = { key: string; piece: Piece; x: number; z: number; y: number; yaw: number; q: Quintain };

/** The moving half of every quintain: one batch of arms and one of sandbags. The posts are ordinary homestead pieces. */
export function createQuintainView(home: ReturnType<typeof createHomesteadView>) {
  let standing: StandingQuintain[] = [];
  let seen: Homestead | null = null;
  let arms: THREE.InstancedMesh | null = null, bags: THREE.InstancedMesh | null = null;
  let asked = false, gone = false, dirty = true;
  const pivot = new THREE.Vector3(), hang = new THREE.Vector3();
  const m = new THREE.Matrix4(), turn = new THREE.Matrix4(), tilt = new THREE.Matrix4();

  /** A part's meshes as one geometry in the homestead's own material: flat colours become vertex colours. */
  function part(scene: THREE.Object3D, name: string) {
    const geos: THREE.BufferGeometry[] = [];
    const holder = scene.getObjectByName(name)!;
    // `post` loads as a group of one mesh per colour; `arm` has the sack below it, which is a part of its own
    const meshes = (holder as THREE.Mesh).isMesh ? [holder as THREE.Mesh] : holder.children.filter((o): o is THREE.Mesh => (o as THREE.Mesh).isMesh && o.name !== "sack");
    for (const mesh of meshes) {
      const g = new THREE.BufferGeometry();
      g.setIndex(mesh.geometry.index);
      for (const a of ["position", "normal"]) g.setAttribute(a, mesh.geometry.getAttribute(a));
      const flat = g.toNonIndexed();
      const c = (mesh.material as THREE.MeshStandardMaterial).color;
      const n = flat.getAttribute("position").count, rgb = new Float32Array(n * 3);
      for (let i = 0; i < n; i++) c.toArray(rgb, i * 3);
      flat.setAttribute("color", new THREE.BufferAttribute(rgb, 3));
      geos.push(flat);
    }
    return mergeGeometries(geos);
  }
  async function load() {
    const { scene } = await loadModel(MODEL);
    if (gone) return;
    const post = part(scene, "post"), arm = part(scene, "arm"), bag = part(scene, "sack");
    pivot.copy(scene.getObjectByName("arm")!.position);
    hang.copy(scene.getObjectByName("sack")!.position);
    const whole = mergeGeometries([post, arm.clone().translate(pivot.x, pivot.y, pivot.z), bag.clone().translate(pivot.x + hang.x, pivot.y + hang.y, pivot.z + hang.z)]);
    home.dress("quintain", post, whole);
    const batch = (g: THREE.BufferGeometry, name: string) => {
      const mesh = tag(new THREE.InstancedMesh(g, home.material, MOST), "building", "homestead");
      mesh.name = name;
      mesh.count = 0;
      mesh.frustumCulled = false; // at most a few hundred triangles, and only drawn while one stands
      mesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
      home.root.add(mesh);
      return mesh;
    };
    arms = batch(arm, "Quintain arms");
    bags = batch(bag, "Quintain sandbags");
    dirty = true;
  }
  function draw() {
    if (!arms || !bags) return;
    arms.count = bags.count = standing.length;
    arms.visible = bags.visible = standing.length > 0;
    for (const [i, s] of standing.entries()) {
      m.makeRotationY(s.yaw + s.q.angle).setPosition(s.x, s.y + pivot.y, s.z);
      arms.setMatrixAt(i, m);
      // the bag flies outward as the arm speeds up
      const out = Math.min(0.42, s.q.spin * s.q.spin * 0.03);
      m.multiply(turn.makeTranslation(hang)).multiply(tilt.makeRotationZ(-out));
      bags.setMatrixAt(i, m);
    }
    arms.instanceMatrix.needsUpdate = bags.instanceMatrix.needsUpdate = true;
  }
  return {
    /** The quintains standing in `plot`; an arm keeps turning while other pieces change around it. */
    sync(plot: Homestead | null) {
      if (plot === seen) return standing;
      seen = plot;
      const was = new Map(standing.map((s) => [s.key, s.q]));
      standing = (plot?.pieces ?? []).filter((p) => p.kind === "quintain").slice(0, MOST).map((piece) => {
        const key = pieceKey(piece);
        return { key, piece, ...piecePoint(piece), y: home.heightOf(piece), yaw: piece.turn * Math.PI / 2, q: was.get(key) ?? restingQuintain() };
      });
      dirty = true;
      return standing;
    },
    /** Fetches the model the first time one is standing or about to be. */
    want() {
      if (asked) return;
      asked = true;
      load().catch(() => {}); // the plain post stands in for it
    },
    update() {
      if (dirty || standing.some((s) => s.q.spin)) draw();
      dirty = false;
    },
    dispose() {
      gone = true;
      for (const mesh of [arms, bags]) if (mesh) { mesh.removeFromParent(); mesh.geometry.dispose(); mesh.dispose(); }
    },
  };
}
