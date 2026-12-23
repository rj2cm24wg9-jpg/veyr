import * as THREE from "three";
import { mergeGeometries } from "three/addons/utils/BufferGeometryUtils.js";
import { tag } from "../engine/tag";
import { BUILD_LIMIT, pieceKey, piecePoint, type Homestead, type Piece } from "../systems/homestead";
import { WHEEL } from "../systems/tool-care";
import { loadModel } from "../engine/models";
import { pieceGeometry } from "./piece-model";
import type { createHomesteadView } from "./homestead-view";

/** Compressed models come with byte normals; the bench's own are floats, and only like can be merged with like. */
function floats(g: THREE.BufferGeometry) {
  for (const name of ["position", "normal"]) {
    const from = g.getAttribute(name), to = new Float32Array(from.count * 3), v = new THREE.Vector3();
    for (let i = 0; i < from.count; i++) v.fromBufferAttribute(from, i).toArray(to, i * 3);
    g.setAttribute(name, new THREE.BufferAttribute(to, 3));
  }
  return g;
}

/** The sharpening wheel on every homestead bench. Its frame is part of the bench; the wheels are one batch, so that one can turn. */
export function createWheelView(home: ReturnType<typeof createHomesteadView>) {
  let benches: Piece[] = [];
  let seen: Homestead | null = null;
  let batch: THREE.InstancedMesh | null = null;
  let asked = false, gone = false, dirty = false;
  let turning: { key: string; axe: THREE.Object3D } | null = null;
  let spin = 0, speed = 0, last = "";
  const m = new THREE.Matrix4(), local = new THREE.Matrix4();

  function place(p: Piece) {
    const at = piecePoint(p);
    return m.makeRotationY(p.turn * Math.PI / 2).setPosition(at.x, home.heightOf(p), at.z);
  }
  async function load() {
    const { scene } = await loadModel("/models/shared_prop_bench_wheel_a.glb");
    if (gone) return;
    const parts: Record<"frame" | "wheel", THREE.Mesh[]> = { frame: [], wheel: [] };
    scene.updateMatrixWorld(true);
    scene.traverse((o) => { if ((o as THREE.Mesh).isMesh) parts[(o as THREE.Mesh).name.startsWith("wheel") || o.parent?.name.startsWith("wheel") ? "wheel" : "frame"].push(o as THREE.Mesh); });
    const wheel = floats(pieceGeometry(parts.wheel)).translate(0, -WHEEL.radius, 0); // it is modelled standing on the ground
    const bench = home.bareBench(), frame = floats(pieceGeometry(parts.frame));
    const still = mergeGeometries([bench, frame]);
    const whole = mergeGeometries([bench, frame, wheel.clone().translate(WHEEL.x, WHEEL.y, 0)]);
    home.dress("bench", still, whole);
    batch = tag(new THREE.InstancedMesh(wheel, home.material, BUILD_LIMIT), "building", "homestead");
    batch.name = "Bench wheels";
    batch.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
    home.root.add(batch);
    dirty = true;
  }
  return {
    sync(plot: Homestead) {
      if (plot === seen) return;
      seen = plot;
      benches = plot.pieces.filter((p) => p.kind === "bench");
      dirty = true;
    },
    any: () => benches.length > 0,
    want() {
      if (asked) return;
      asked = true;
      load().catch(() => {}); // the plain bench stands in for it
    },
    /** Starts the wheel of one bench with an axe laid to it, or lets it run down. */
    grind(piece: Piece | null, axe?: THREE.Object3D) {
      turning?.axe.removeFromParent();
      turning = null;
      if (!piece || !axe) return;
      last = pieceKey(piece);
      place(piece).decompose(axe.position, axe.quaternion, axe.scale);
      home.root.add(axe);
      turning = { key: last, axe };
    },
    update(dt: number) {
      speed += ((turning ? 16 : 0) - speed) * Math.min(1, dt * (turning ? 5 : 1.4));
      if (speed > 0.05) { spin = (spin + speed * dt) % (Math.PI * 2); dirty = true; }
      if (!batch || !dirty) return;
      dirty = false;
      for (const [i, p] of benches.entries())
        batch.setMatrixAt(i, place(p).multiply(local.makeRotationZ(pieceKey(p) === last ? -spin : 0).setPosition(WHEEL.x, WHEEL.y, 0)));
      batch.count = benches.length;
      batch.instanceMatrix.needsUpdate = true;
      batch.computeBoundingSphere();
    },
    dispose() {
      gone = true;
      turning?.axe.removeFromParent();
      if (batch) { batch.removeFromParent(); batch.geometry.dispose(); batch.dispose(); }
    },
  };
}
