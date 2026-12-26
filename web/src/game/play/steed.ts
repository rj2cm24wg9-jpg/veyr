/**
 * The hero's steed in the scene: the Quaternius horse (models/animal_horse.glb, already used by the
 * toy gallery) with a code-built saddle and blanket, one merged mesh. It is only built and drawn
 * while ridden, so it costs nothing on foot.
 */
import * as THREE from "three";
import { surface } from "../engine/surface";
import { ModelActor, loadModel, modelReady, type ModelTemplate } from "../engine/models";
import type { DisposeLater } from "../engine/dispose";
import { FISTS, STEED_HEIGHT, SADDLE_Y, STEED_SPEED } from "../data/steed";

const URL = "/models/animal_horse.glb";
/** A chestnut horse: the toy gallery's horse is painted, this one is not. */
const COAT = 0xb08a6a;

/** The horse's back under the rider: metres from the middle of its barrel, every 20 degrees from straight up, and how much more towards withers and croup. */
const GIRTH = [0.345, 0.352, 0.314, 0.252, 0.217, 0.204, 0.21, 0.204, 0.2, 0.196], SWAY = [0.6, 0.4];
/** How far the rider sits above that back: the saddle's thickness at its lowest. */
const SEAT = 0.04;
/** How many bits a rein is drawn in. */
const REIN = 8;

/** Tack that lies on the horse, `out` metres off its hide: built around the barrel, its origin the top of the back. */
function saddleGeometry(blanket: number) {
  const pos: number[] = [], col: number[] = [], index: number[] = [], c = new THREE.Color();
  const patch = (degs: number[], rows: number[], at: (deg: number, row: number) => { z: number; out: number; hex: number }) => {
    const first = pos.length / 3;
    for (const d of degs) for (const r of rows) {
      const { z, out, hex } = at(d, r), a = Math.min(Math.abs(d) / 20, GIRTH.length - 1.001), i = Math.floor(a), t = (d * Math.PI) / 180;
      const hide = (n: number) => GIRTH[n] + (SWAY[n] ?? 0) * z * z, far = THREE.MathUtils.lerp(hide(i), hide(i + 1), a - i) + out;
      pos.push(Math.sin(t) * far, Math.cos(t) * far - GIRTH[0], z);
      c.setHex(hex).toArray(col, col.length);
    }
    for (let i = 0; i + 1 < degs.length; i++) for (let j = 0; j + 1 < rows.length; j++) {
      const n = first + i * rows.length + j;
      index.push(n, n + 1, n + rows.length, n + rows.length, n + 1, n + rows.length + 1);
    }
  };
  const span = (from: number, to: number, n: number) => Array.from({ length: n + 1 }, (_, i) => from + ((to - from) * i) / n), { smoothstep, lerp } = THREE.MathUtils;
  // a blanket with a woven edge
  patch([-84, -77, -76, ...span(-60, 60, 8), 76, 77, 84], [-0.38, -0.352, -0.35, -0.2, 0, 0.2, 0.35, 0.352, 0.38], (d, z) => ({ z: z - 0.02, out: 0.012, hex: Math.abs(z) > 0.351 || Math.abs(d) > 76.5 ? 0xb08d50 : blanket }));
  // the saddle: a seat between pommel and cantle, and a flap down each side
  patch(span(-112, 112, 28), span(-1, 1, 10), (d, r) => {
    const side = Math.abs(d), flap = smoothstep(side, 26, 48), z = lerp(-0.02, 0.05, flap) + r * lerp(0.25, 0.14, flap) * Math.sqrt(1 - Math.max(0, side - 92) ** 2 / 460);
    const crest = Math.cos((Math.min(side, 44) / 44) * Math.PI * 0.5) ** 0.7, rise = (0.085 * Math.exp(-(((z - 0.2) / 0.05) ** 2)) + 0.12 * Math.exp(-(((z + 0.24) / 0.06) ** 2))) * crest;
    return { z, out: lerp(SEAT, 0.024, smoothstep(side, 0, 60)) + rise, hex: Math.abs(r) > 0.95 || side > 108 ? 0x2e1c12 : rise > 0.05 ? 0x4a2e1c : 0x6b4429 };
  });
  // the girth under the belly, and a stirrup leather over each flap
  patch(span(100, 260, 16).map((d) => (d > 180 ? d - 360 : d)).slice(0, 9), [-1, 1], (d, r) => ({ z: 0.06 + r * 0.035, out: 0.008, hex: 0x3a2416 }));
  patch(span(-180, -100, 8), [-1, 1], (d, r) => ({ z: 0.06 + r * 0.035, out: 0.008, hex: 0x3a2416 }));
  for (const s of [-1, 1]) patch((s < 0 ? span(-104, -40, 6) : span(40, 104, 6)), [-1, 1], (d, r) => ({ z: 0.05 + r * 0.02, out: 0.034, hex: 0x3a2416 }));
  // the reins: laid from the bit to the hands every frame (SteedBody.reins), so only their order and colour are set here
  for (let side = 0; side < 2; side++) patch(span(0, 1, REIN), [-1, 1], () => ({ z: 0, out: 0, hex: 0x2e1c12 }));
  const body = new THREE.BufferGeometry();
  body.setAttribute("position", new THREE.Float32BufferAttribute(pos, 3));
  body.setAttribute("color", new THREE.Float32BufferAttribute(col, 3));
  body.setIndex(index);
  body.computeVertexNormals();
  return body;
}

export class SteedBody {
  readonly group = new THREE.Group();
  private actor: ModelActor | null = null;
  private saddle: THREE.Mesh;
  private head: THREE.Object3D | undefined;
  private bit = new THREE.Vector3();
  private disposed = false;
  private tmp = new THREE.Vector3();
  private from = new THREE.Vector3();
  private to = new THREE.Vector3();
  /** Height of the saddle above the hooves this frame (it rises and falls with the gait). */
  seat = SADDLE_Y;

  constructor(blanket = 0x7a2a2a) {
    this.group.name = "steed";
    this.saddle = new THREE.Mesh(saddleGeometry(blanket), surface({ vertexColors: true, roughness: 0.68, side: THREE.DoubleSide }));
    this.saddle.position.y = SADDLE_Y;
    this.group.add(this.saddle);
    const tpl = modelReady(URL);
    if (tpl) this.wear(tpl);
    else loadModel(URL).then((t) => this.wear(t), () => {});
  }

  get ready() {
    return !!this.actor;
  }

  private wear(tpl: ModelTemplate) {
    if (this.disposed) return;
    const a = new ModelActor(tpl, 1, 1, COAT);
    a.fit(STEED_HEIGHT);
    this.group.add(a.root);
    this.actor = a;
    // girthed on where it stands idle, straight under the rider: from there it goes with the back, whatever the gait
    a.pose("Idle", 1, undefined, 1, 5);
    this.group.updateMatrixWorld(true);
    a.node("Torso2")?.attach(this.saddle);
    this.head = a.node("Head");
    this.head?.worldToLocal(this.bit.set(0, 1.46, 1.3).applyMatrix4(this.group.matrixWorld));
    this.reins();
    this.saddle.geometry.computeBoundingSphere();
  }

  /** Pose the horse for a ground speed (m/s) and keep the saddle on its back. */
  update(dt: number, speed: number) {
    const a = this.actor;
    if (!a) return;
    if (speed > STEED_SPEED.trot * 0.9) a.pose("Gallop", dt, undefined, Math.max(0.7, speed / 8.5));
    else if (speed > 0.3) a.pose("Walk", dt, undefined, Math.max(0.6, speed / 2.4));
    else a.pose("Idle", dt, undefined, 1, 5);
    this.group.updateMatrixWorld(true);
    const y = this.group.worldToLocal(this.saddle.getWorldPosition(this.tmp)).y + SEAT;
    this.seat += (THREE.MathUtils.clamp(y, SADDLE_Y - 0.3, SADDLE_Y + 0.3) - this.seat) * Math.min(1, dt * 20);
    this.reins();
  }

  /** From each corner of the mouth, clear of the neck, to the fists. */
  private reins() {
    if (!this.head) return;
    const { group, saddle, tmp, from, to } = this, at = saddle.geometry.getAttribute("position") as THREE.BufferAttribute;
    let v = at.count - 4 * (REIN + 1);
    for (const s of [-1, 1]) {
      group.worldToLocal(this.head.localToWorld(from.copy(this.bit))).x += s * 0.065;
      to.set(s * FISTS.x, this.seat + FISTS.y, FISTS.z);
      for (let i = 0; i <= REIN; i++) {
        const k = i / REIN, out = Math.sin(k * Math.PI);
        tmp.lerpVectors(from, to, k);
        tmp.x += s * 0.1 * out;
        tmp.y -= 0.07 * out;
        saddle.worldToLocal(group.localToWorld(tmp));
        at.setXYZ(v++, tmp.x, tmp.y - 0.011, tmp.z);
        at.setXYZ(v++, tmp.x, tmp.y + 0.011, tmp.z);
      }
    }
    at.needsUpdate = true;
  }

  dispose(defer?: DisposeLater) {
    if (this.disposed) return;
    this.disposed = true;
    this.group.parent?.remove(this.group);
    this.actor?.dispose(defer);
    const kill = (r: { dispose: () => void }) => (defer ? defer(r) : r.dispose());
    kill(this.saddle.geometry);
    kill(this.saddle.material as THREE.Material);
  }
}
