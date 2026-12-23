import * as THREE from "three";
import { GUARD_BREAK_STAGGER, RIPOSTE_WINDOW } from "../systems/combat/riposte.ts";
import { tag } from "../engine/tag.ts";
import { CRACK, CRACKS, EMBER, SOOT } from "./blocking.ts";
import { heroGuard } from "./hero-guard.ts";
import { ParryCue } from "./parry-cue.ts";

/**
 * CB-04 seen from behind: a guard about to go sags and cracks, a broken one throws your own hero
 * open, and a parry throws the blow aside and draws the sword back for the riposte. Only reads the pose the
 * hero is already given and never decides a blow, like blocking.ts, which does the same through the hero's eyes.
 */

/** A blow met on the shield also ends in "hurt", but for 0.35 s, and the rite's stagger is 1.2 s: only a broken guard lasts this long. */
const broken = (seconds: number) => Math.abs(seconds - GUARD_BREAK_STAGGER) < 0.15;

export class Stagger {
  /** 0 to 1 through a broken guard's stagger; -1 when there is none */
  at = -1;
  /** 0 sound to 1 about to break, while the guard is up */
  strain = 0;
  /** seconds since a parry, while its riposte is there to take; -1 when there is none */
  turned = -1;
  private parries = heroGuard.parries;
  private cue = new ParryCue();
  private dt = 0;
  private up = false;
  private guarded = false;
  private last = 0;
  private long = false;
  private mark: THREE.Mesh | null = null;

  /** Once a frame, with the pose's own clock (`at`, 0 to 1 through the action). */
  step(action: string, at: number, block: boolean, dt: number) {
    heroGuard.clock += this.dt = dt;
    if (block && !this.up) heroGuard.raisedAt = heroGuard.clock;
    this.up = block;
    if (this.turned >= 0 && ((this.turned += dt) >= RIPOSTE_WINDOW || SPENT.has(action))) this.turned = -1;
    if (heroGuard.parries !== this.parries) {
      this.parries = heroGuard.parries;
      this.turned = 0;
    }
    this.strain = block || (this.guarded && action === "hurt") ? THREE.MathUtils.clamp(1 - heroGuard.stamina / CRACKS, 0, 1) : 0;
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

  /** The shield arm throwing the blow aside, 0 to 1 and back in the first moments of a parry. */
  get sweep() {
    return this.turned < 0 ? 0 : Math.min(1, this.turned / 0.04) * (1 - THREE.MathUtils.smoothstep(this.turned, 0.14, 0.4));
  }

  /** The sword drawn back while a riposte is there to take. */
  get ready() {
    return this.turned < 0 ? 0 : THREE.MathUtils.smoothstep(this.turned, 0.05, 0.2);
  }

  /** The crack that runs across the shield in first person, beside the arm that holds it, or a glint
   *  over the drawn sword that dwindles as the riposte runs out. One draw, only while there is something to say. */
  show(hero: THREE.Object3D) {
    this.cue.step(hero, this.dt);
    const broke = this.at >= 0, riposte = !broke && this.turned >= 0, grown = broke ? CRACK.length : Math.ceil(Math.sqrt(this.strain) * CRACK.length);
    if (!grown && !riposte) {
      if (this.mark) this.mark.visible = false;
      return;
    }
    if (!this.mark) {
      this.mark = tag(new THREE.Mesh(glint(), paint), "fx", "shared");
      this.mark.renderOrder = 9;
      this.mark.onBeforeRender = faceEye;
      hero.add(this.mark);
    }
    this.mark.visible = true;
    if (riposte) {
      this.mark.geometry = glint();
      this.mark.position.set(-0.55, 1.75, 0);
      this.mark.scale.setScalar(0.4 * (1 - 0.6 * this.turned / RIPOSTE_WINDOW));
      paint.opacity = 1;
      return;
    }
    this.mark.position.set(0.5, 1.25, 0.25);
    this.mark.geometry = crack(grown);
    // it grows in place while the guard holds, then bursts
    this.mark.scale.setScalar(broke ? 0.78 * (1 + 0.3 * (1 - (1 - this.at) ** 3)) : 0.75);
    paint.opacity = broke ? 1 - THREE.MathUtils.smoothstep(this.at, 0.5, 1) : 1;
  }
}

/** What takes the riposte, or lets it go: as in blocking.ts. */
const SPENT = new Set(["light1", "light2", "light3", "heavy", "dodge", "hurt", "dead"]);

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

let star: THREE.BufferGeometry | null = null;
/** blocking.ts's gold, deeper: against open sky and pale steel the hand's own gold washes out to cream. */
const AMBER = new THREE.Color(0xffa62e);
/** A four-pointed glint, amber on soot. */
function glint() {
  if (star) return star;
  const pos: number[] = [], rgb: number[] = [];
  for (const [colour, grow] of [[SOOT, 0.045], [AMBER, 0]] as const)
    for (let i = 0; i < 4; i++) {
      const a = i * Math.PI / 2 + 0.3, far = (i % 2 ? 0.62 : 1) + grow * 1.6, w = 0.1 + grow * 0.7;
      const x = Math.cos(a), y = Math.sin(a);
      pos.push(x * far, y * far, 0, -y * w, x * w, 0, y * w, -x * w, 0);
      for (let k = 0; k < 3; k++) rgb.push(colour.r, colour.g, colour.b);
    }
  star = new THREE.BufferGeometry();
  star.setAttribute("position", new THREE.Float32BufferAttribute(pos, 3));
  star.setAttribute("color", new THREE.Float32BufferAttribute(rgb, 3));
  return star;
}
