import * as THREE from "three";
import { GUARD_BREAK_STAGGER } from "../systems/combat/riposte.ts";
import { tag } from "../engine/tag.ts";
import { CRACK, CRACKS, EMBER, SOOT } from "./blocking.ts";
import { heroStamina } from "./hero-stamina.ts";

/**
 * CB-04 seen from behind: a guard about to go sags and cracks, a broken one throws your own hero
 * open. Only reads the pose the hero is already
 * given and never decides a blow, like blocking.ts, which does the same through the hero's eyes.
 */

/** A blow met on the shield also ends in "hurt", but for 0.35 s, and the rite's stagger is 1.2 s: only a broken guard lasts this long. */
const broken = (seconds: number) => Math.abs(seconds - GUARD_BREAK_STAGGER) < 0.15;

export class Stagger {
  /** 0 to 1 through a broken guard's stagger; -1 when there is none */
  at = -1;
  /** 0 sound to 1 about to break, while the guard is up */
  strain = 0;
  private guarded = false;
  private last = 0;
  private long = false;
  private mark: THREE.Mesh | null = null;

  /** Once a frame, with the pose's own clock (`at`, 0 to 1 through the action). */
  step(action: string, at: number, block: boolean, dt: number) {
    this.strain = block || (this.guarded && action === "hurt") ? THREE.MathUtils.clamp(1 - heroStamina.share / CRACKS, 0, 1) : 0;
    if (action !== "hurt") {
      this.guarded = block;
      this.long = false;
      this.last = 0;
      return (this.at = -1);
    }
    if (at < this.last) this.long = false; // struck again
    // how fast the clock runs says how long the stagger is
    else if (at > this.last && dt > 0) this.long = broken(dt / (at - this.last));
    this.last = at;
    return (this.at = this.guarded && this.long && at < 1 ? at : -1);
  }

  /** How far open the hero stands: thrown at once, held, then gathered in as the stagger ends. */
  get open() {
    return this.at < 0 ? 0 : Math.min(1, this.at / 0.1) * (1 - THREE.MathUtils.smoothstep(this.at, 0.55, 1));
  }

  /** The crack that runs across the shield in first person, beside the arm that holds it. One draw, only while it burns. */
  show(hero: THREE.Object3D) {
    const broke = this.at >= 0, grown = broke ? CRACK.length : Math.ceil(Math.sqrt(this.strain) * CRACK.length);
    if (!grown) {
      if (this.mark) this.mark.visible = false;
      return;
    }
    if (!this.mark) {
      this.mark = tag(new THREE.Mesh(crack(grown), paint), "fx", "shared");
      this.mark.position.set(0.5, 1.25, 0.25);
      this.mark.renderOrder = 9;
      this.mark.onBeforeRender = faceEye;
      hero.add(this.mark);
    }
    this.mark.visible = true;
    this.mark.geometry = crack(grown);
    // it grows in place while the guard holds, then bursts
    this.mark.scale.setScalar(broke ? 0.78 * (1 + 0.3 * (1 - (1 - this.at) ** 3)) : 0.75);
    paint.opacity = broke ? 1 - THREE.MathUtils.smoothstep(this.at, 0.5, 1) : 1;
  }
}

const paint = new THREE.MeshBasicMaterial({ vertexColors: true, transparent: true, depthTest: false, depthWrite: false, side: THREE.DoubleSide });
const at = new THREE.Vector3(), size = new THREE.Vector3(), turn = new THREE.Quaternion();
function faceEye(this: THREE.Object3D, _r: unknown, _s: unknown, camera: THREE.Camera) {
  this.matrixWorld.decompose(at, turn, size);
  this.matrixWorld.compose(at, camera.getWorldQuaternion(turn), size);
}

/** Both arms of the crack run out from the boss together. */
const SPREAD = [0, 3, 1, 4, 6, 8, 2, 5, 7, 9];
const made: THREE.BufferGeometry[] = [];
/** The crack's first `n` slivers as one flat mesh, soot under ember. */
function crack(n: number) {
  if (made[n]) return made[n];
  const pos: number[] = [], rgb: number[] = [];
  for (const [colour, wide, over] of [[SOOT, 0.085, 0.07], [EMBER, 0.042, 0]] as const)
    for (const [ax, ay, bx, by] of SPREAD.slice(0, n).map((i) => CRACK[i])) {
      const l = Math.hypot(bx - ax, by - ay), ux = (bx - ax) / l, uy = (by - ay) / l, mx = (ax + bx) / 2, my = (ay + by) / 2;
      const a = [ax - ux * over, ay - uy * over], b = [bx + ux * over, by + uy * over], l1 = [mx - uy * wide, my + ux * wide], r1 = [mx + uy * wide, my - ux * wide];
      for (const [x, y] of [a, r1, l1, l1, r1, b]) { pos.push(x, y, 0); rgb.push(colour.r, colour.g, colour.b); }
    }
  const g = new THREE.BufferGeometry();
  g.setAttribute("position", new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute("color", new THREE.Float32BufferAttribute(rgb, 3));
  return (made[n] = g);
}
