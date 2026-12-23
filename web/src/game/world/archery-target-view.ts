import * as THREE from "three";
import { tag } from "../engine/tag";
import { loadModel } from "../engine/models";
import { pieceKey, piecePoint, type Homestead, type Piece } from "../systems/homestead";
import { ARROW_SPEED } from "../systems/combat/bow";
import { TARGET, type End, type Shot } from "../systems/archery-target";
import { pieceGeometry } from "./piece-model";
import type { createHomesteadView } from "./homestead-view";

const MOST = 40;
/** how far a head sinks into the straw */
const SUNK = 0.13;
type Arrow = { target: string; from: THREE.Vector3; to: THREE.Vector3; drop: number; dur: number; t: number; stays: boolean; land: () => void };
export type StandingTarget = { key: string; piece: Piece; x: number; z: number; y: number; yaw: number; end: End | null };

const meshesOf = (scene: THREE.Object3D) => {
  const out: THREE.Mesh[] = [];
  scene.traverse((o) => { if ((o as THREE.Mesh).isMesh) out.push(o as THREE.Mesh); });
  return out;
};

/** The arrows shot at archery targets, flying and standing in the straw, in one batch. The targets are ordinary homestead pieces. */
export function createTargetView(home: ReturnType<typeof createHomesteadView>, arrowUrl: string) {
  let standing: StandingTarget[] = [];
  let seen: Homestead | null = null;
  let batch: THREE.InstancedMesh | null = null;
  let arrows: Arrow[] = [];
  let asked = false, gone = false, dirty = false;
  const m = new THREE.Matrix4(), at = new THREE.Vector3(), way = new THREE.Vector3(), turn = new THREE.Quaternion(), size = new THREE.Vector3(1.4, 1.4, 1.4), ahead = new THREE.Vector3(0, 0, 1);

  async function load() {
    const [target, arrow] = await Promise.all([loadModel("/models/shared_prop_archery_target_a.glb"), loadModel(arrowUrl)]);
    if (gone) return;
    const g = pieceGeometry(meshesOf(target.scene));
    home.dress("archery_target", g, g.clone());
    batch = tag(new THREE.InstancedMesh(pieceGeometry(meshesOf(arrow.scene)), home.material, MOST), "building", "homestead");
    batch.name = "Target arrows";
    batch.frustumCulled = false; // only drawn while an arrow flies or stands
    batch.visible = false;
    batch.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
    home.root.add(batch);
    dirty = true;
  }
  return {
    sync(plot: Homestead) {
      if (plot === seen) return standing;
      seen = plot;
      const was = new Map(standing.map((s) => [s.key, s.end]));
      standing = plot.pieces.filter((p) => p.kind === "archery_target").map((piece) => {
        const key = pieceKey(piece);
        return { key, piece, ...piecePoint(piece), y: home.heightOf(piece), yaw: piece.turn * Math.PI / 2, end: was.get(key) ?? null };
      });
      arrows = arrows.filter((a) => standing.some((s) => s.key === a.target));
      dirty = true;
      return standing;
    },
    /** Fetches the models the first time a target is standing or about to be. */
    want() {
      if (asked) return;
      asked = true;
      load().catch(() => {}); // the plain shape stands in for it
    },
    stuck: (key: string) => arrows.filter((a) => a.target === key && a.stays && a.t >= a.dur).length,
    pull(key: string) {
      arrows = arrows.filter((a) => a.target !== key);
      dirty = true;
    },
    /** Sends an arrow from the bow to where the shot struck, or on past it; `land` is called as it arrives. */
    loose(s: StandingTarget, from: THREE.Vector3, shot: Shot, land: () => void) {
      const nx = Math.sin(s.yaw), nz = Math.cos(s.yaw);
      const to = new THREE.Vector3(s.x + nx * TARGET.face + nz * shot.u, s.y + TARGET.high + shot.v, s.z + nz * TARGET.face - nx * shot.u);
      const stays = shot.points > 0;
      if (!stays) {
        // past the target, down to the ground behind it
        way.subVectors(to, from).setY(0).normalize();
        to.addScaledVector(way, 3.5).setY(s.y + 0.05);
      }
      if (arrows.length >= MOST) arrows.shift();
      arrows.push({ target: s.key, from: from.clone(), to, drop: shot.drop, dur: Math.max(0.05, from.distanceTo(to) / ARROW_SPEED), t: 0, stays, land });
    },
    update(dt: number) {
      for (const a of arrows) {
        if (a.t >= a.dur) continue;
        dirty = true;
        a.t = Math.min(a.dur, a.t + dt);
        if (a.t >= a.dur) a.land();
      }
      const flown = arrows.filter((a) => a.stays || a.t < a.dur);
      if (flown.length !== arrows.length) arrows = flown;
      if (!batch || !dirty) return;
      dirty = false;
      for (const [i, a] of arrows.entries()) {
        const k = a.t / a.dur;
        way.subVectors(a.to, a.from);
        at.copy(a.from).addScaledVector(way, k);
        at.y += a.drop * k * (1 - k);
        way.y += a.drop * (1 - 2 * k);
        way.normalize();
        if (k >= 1) at.addScaledVector(way, SUNK);
        batch.setMatrixAt(i, m.compose(at, turn.setFromUnitVectors(ahead, way), size));
      }
      batch.count = arrows.length;
      batch.visible = arrows.length > 0;
      batch.instanceMatrix.needsUpdate = true;
    },
    dispose() {
      gone = true;
      if (batch) { batch.removeFromParent(); batch.geometry.dispose(); batch.dispose(); }
    },
  };
}
