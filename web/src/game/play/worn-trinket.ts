/**
 * The worn trinket, on the hero: Elspeth's hound bell swings from the belt, an amulet lies on the chest, a ring sits on
 * the hand (and on the hand you see in first person). Looks only: the item, its numbers and the save are untouched.
 *
 * It costs no draw. The body the hero is posed by stays in the scene behind the painted one with none of its triangles
 * drawn, and the renderer still issues a call for it; while a trinket is worn that empty call is left out.
 */
import * as THREE from "three";
import { facets } from "./held-look.ts";
import { Shapes, houndBell, type P } from "./trinket-shapes.ts";

type Bone = "hips" | "chest" | "handR";
type Place = { bone: Bone; at: P; turn?: P; swings?: boolean };

const GOLD: P = [206, 160, 70], SILVER: P = [186, 192, 200], BRONZE: P = [176, 122, 70], RED: P = [158, 46, 38];
const GEMS: Record<string, [gem: P, lit: P, metal: P]> = {
  trk_home_amethyst_ring: [[134, 82, 196], [196, 156, 240], BRONZE],
  trk_home_sapphire_amulet: [[44, 92, 190], [140, 182, 244], SILVER],
  trk_home_ruby_amulet: [[176, 28, 42], [244, 120, 116], GOLD],
};

/** Metres in the bone's own frame: +x the hero's left, +z ahead. */
// The bell hangs outside the cloak: any closer to the hip and the player, who sees the hero from behind, never sees it.
const PLACES: Record<string, Place> = {
  trk_hound_bell: { bone: "hips", at: [0.26, 0.07, -0.12], swings: true },
  trk_home_sapphire_amulet: { bone: "chest", at: [0, 0.12, 0.15] },
  trk_home_ruby_amulet: { bone: "chest", at: [0, 0.12, 0.15] },
  trk_home_amethyst_ring: { bone: "handR", at: [0, -0.07, 0.03] },
};
export const WORN_TRINKETS = Object.keys(PLACES);

/** A cut stone: a table, a girdle and a point, paler where the light would catch it. Faces +z. */
function stone(s: Shapes, x: number, y: number, z: number, w: number, h: number, d: number, gem: P, lit: P) {
  const ring = (k: number, dz: number): P[] => Array.from({ length: 6 }, (_, j) => { const a = (-Math.PI * j) / 3 + Math.PI / 2; return [x + Math.cos(a) * w * k, y + Math.sin(a) * h * k, z + dz] as const; });
  s.loft([ring(1, 0), ring(1, d * 0.4), ring(0.55, d)], (i, j) => (i && (j === 0 || j === 5) ? lit : gem));
}

function shape(id: string): number[] {
  const s = new Shapes();
  if (id === "trk_hound_bell") {
    // Boe's red leather, a brass ring and the bell, hung from the belt at the origin
    s.strap([0, 12, 0], [0, -62, 0], [0, 0, 1], 24, 8, RED);
    s.strap([0, -52, 0], [0, -66, 0], [0, 0, 1], 30, 13, GOLD);
    houndBell(s, 0, -58, 0, 38, 8);
    return s.rows;
  }
  const [gem, lit, metal] = GEMS[id];
  if (id.endsWith("_ring")) {
    ring(s, 13, gem, lit, metal);
    return s.rows;
  }
  // a chain from the shoulders, a bezel and the stone
  for (const x of [-1, 1]) s.strap([92 * x, 74, -22], [6 * x, -64, 4], [x * 0.6, 0.55, 0.58], 9, 6, metal);
  s.turned([0, -78, 4], [[0, 8], [16, 6]], 5, metal);
  const back = (k: number, z: number): P[] => Array.from({ length: 6 }, (_, j) => { const a = (-Math.PI * j) / 3 + Math.PI / 2; return [Math.cos(a) * 32 * k, -112 + Math.sin(a) * 40 * k, z] as const; });
  s.loft([back(0.9, -4), back(1, 6)], metal);
  stone(s, 0, -112, 4, 25, 32, 18, gem, lit);
  return s.rows;
}

/** A band round the y axis, `r` its inner radius, with its stone on +z. */
function ring(s: Shapes, r: number, gem: P, lit: P, metal: P) {
  const N = 10, w = 5, t = 4;
  const at = (k: number, rr: number, y: number): P => [Math.sin((2 * Math.PI * k) / N) * rr, y, Math.cos((2 * Math.PI * k) / N) * rr];
  for (let k = 0; k < N; k++) {
    const c = [at(k, r + t, -w), at(k, r + t, w), at(k, r, w), at(k, r, -w)], d = [at(k + 1, r + t, -w), at(k + 1, r + t, w), at(k + 1, r, w), at(k + 1, r, -w)];
    for (let j = 0; j < 4; j++) s.quad(c[j], d[j], d[(j + 1) % 4], c[(j + 1) % 4], metal);
  }
  stone(s, 0, 0, r + 2, 10, 12, 11, gem, lit);
  return s.rows;
}

/** The mesh for a trinket, hung from its own origin; null when the item has no look. */
export function trinketMesh(id: string): THREE.Mesh | null {
  return PLACES[id] ? facets(shape(id), "worn:" + id, 0) : null;
}

type Body = { bones: Record<string, THREE.Object3D>; mesh: THREE.Object3D };
type Skin = { holder(bone: string): THREE.Object3D | null } | null;

/** Keeps the worn trinket on whichever body is on screen. `update` runs once a frame, after the body is posed. */
export class TrinketWear {
  private id = "";
  private mesh: THREE.Mesh | null = null;
  private inHand: THREE.Mesh | null = null;
  private bared: THREE.Object3D | null = null;
  private was = new THREE.Vector3();
  private pace = new THREE.Vector3();
  private swing = { x: 0, z: 0, vx: 0, vz: 0 };
  private now = new THREE.Vector3();
  private turn = new THREE.Quaternion();

  /** `hand`: the right hand drawn in first person, when there is one. */
  update(items: readonly { def: string; equipped: boolean }[], body: Body | null, skin: Skin, dt: number, hand: THREE.Object3D | null = null) {
    const id = items.find((i) => i.equipped && PLACES[i.def])?.def ?? "";
    if (id !== this.id) this.take(id);
    const place = PLACES[id];
    // the empty draw comes back the moment nothing is worn, or the painted body is not there to cover for it
    const bare = place && skin ? body?.mesh ?? null : null;
    if (bare !== this.bared) {
      this.bared?.layers.enable(0);
      bare?.layers.disable(0);
      this.bared = bare;
    }
    if (!place || !this.mesh || !body) return;
    const host = skin?.holder(place.bone) ?? body.bones[place.bone];
    if (host && this.mesh.parent !== host) {
      host.add(this.mesh);
      this.settle();
    }
    if (place.swings) this.sway(dt);
    if (this.inHand && hand && this.inHand.parent !== hand) hand.add(this.inHand);
  }

  private take(id: string) {
    for (const m of [this.mesh, this.inHand]) { m?.removeFromParent(); m?.geometry.dispose(); }
    this.id = id;
    this.mesh = id ? trinketMesh(id) : null;
    this.inHand = null;
    if (!this.mesh) return;
    this.mesh.position.set(...PLACES[id].at);
    if (id.endsWith("_ring")) {
      // an archer's thumb ring: round the thumb where it closes over the haft, the stone up towards the eye
      this.inHand = trinketMesh(id)!;
      const along = new THREE.Vector3(-0.021, 0.01, -0.017).normalize();
      const up = new THREE.Vector3(0, 1, 0.35).projectOnPlane(along).normalize();
      this.inHand.quaternion.setFromRotationMatrix(new THREE.Matrix4().makeBasis(along.clone().cross(up), along, up));
      this.inHand.position.set(-0.0245, 0.036, 0.0305);
      this.inHand.scale.setScalar(1.45);
    }
  }

  private settle() {
    this.mesh!.getWorldPosition(this.was);
    this.pace.set(0, 0, 0);
    this.swing = { x: 0, z: 0, vx: 0, vz: 0 };
  }

  /** A bell on a strap: it trails when the hero sets off, swings on when they stop, and never swings into the leg. */
  private sway(dt: number) {
    if (!(dt > 0)) return;
    const m = this.mesh!, s = this.swing;
    m.getWorldPosition(this.now);
    if (this.now.distanceTo(this.was) > 2) return this.settle(); // stepped through a door
    const v = this.now.clone().sub(this.was).divideScalar(dt);
    const push = v.clone().sub(this.pace).applyQuaternion(m.parent!.getWorldQuaternion(this.turn).invert());
    this.pace.copy(v);
    this.was.copy(this.now);
    const t = Math.min(dt, 0.05);
    s.vz += THREE.MathUtils.clamp(-push.x, -1.5, 1.5) * 1.6;
    s.vx += THREE.MathUtils.clamp(push.z, -1.5, 1.5) * 1.6;
    s.vx = (s.vx - 70 * s.x * t) / (1 + 3.5 * t);
    s.vz = (s.vz - 70 * s.z * t) / (1 + 3.5 * t);
    s.x = THREE.MathUtils.clamp(s.x + s.vx * t, -0.7, 0.7);
    s.z = THREE.MathUtils.clamp(s.z + s.vz * t, 0, 0.6);
    m.rotation.set(s.x, 0, s.z);
  }
}
