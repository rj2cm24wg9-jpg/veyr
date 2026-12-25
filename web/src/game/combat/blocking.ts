import * as THREE from "three";
import { GUARD_BREAK_STAGGER, RIPOSTE_WINDOW } from "../systems/combat/riposte.ts";

/**
 * CB-04 in first person: the shield loop made visible. Raise, meet a blow, tire, break; or meet it on the
 * beat, turn it aside and answer. The rules (0.22 s parry, stamina a blow costs, break at 0, 0.8 s riposte)
 * are Game.ts's and riposte.ts's; nothing here decides or changes a blow, so other players and saves never
 * depend on it.
 */

export type GuardInput = { blocking: boolean; action: string; blockT?: number; stam?: number; maxStam?: number };
export type GuardEvent = "block" | "parry" | "break" | null;

/** Share of stamina under which the arm begins to tire. */
const TIRED = 0.55;
/** Share of stamina under which the shield begins to crack: a few more blows and the guard goes. */
export const CRACKS = 0.4;

/** What the guard has just been through, read from the player's own state once a frame. */
export class GuardWatch {
  /** 1 as a blow lands on the shield, back to 0 in a quarter of a second; bigger blows start higher (to 1.6) */
  kick = 0;
  /** 0 fresh to 1 spent, while the guard is up */
  tired = 0;
  /** 0 sound to 1 about to break, while the guard is up */
  strain = 0;
  /** seconds left of a broken guard, and of the opening a parry made */
  broken = 0;
  open = 0;
  private was: GuardInput | null = null;
  private lastParry = 0;

  /** `parry` is the caller's parry pulse: it jumps up on the frame a blow is turned aside. */
  step(p: GuardInput, parry: number, dt: number): GuardEvent {
    const was = this.was;
    const stam = p.stam ?? 1, max = p.maxStam || 1;
    this.kick = Math.max(0, this.kick - dt * 4.5);
    this.broken = Math.max(0, this.broken - dt);
    this.open = Math.max(0, this.open - dt);
    let ev: GuardEvent = null;
    if (parry > this.lastParry) {
      this.open = RIPOSTE_WINDOW;
      ev = "parry";
    } else if (was?.blocking) {
      const lost = (was.stam ?? 1) - stam;
      if (!p.blocking && p.action === "hurt" && stam <= 0.01) {
        this.broken = GUARD_BREAK_STAGGER;
        this.open = 0;
        ev = "break";
      } else if (p.blocking && lost > 0.5 && (p.action === "none" || p.action === "hurt" || p.action === "charge")) {
        // only a blow met drains a raised guard; a roll or a swing spends stamina under its own action
        this.kick = Math.min(1.6, 0.8 + lost / max * 2.5);
        ev = "block";
      }
    }
    // the answer has been given
    if (p.action.startsWith("light") || p.action === "heavy" || p.action === "dodge") this.open = 0;
    const want = p.blocking ? THREE.MathUtils.clamp(1 - stam / max / TIRED, 0, 1) : 0;
    this.tired += (want - this.tired) * (1 - Math.exp(-dt * 6));
    const near = p.blocking ? THREE.MathUtils.clamp(1 - stam / max / CRACKS, 0, 1) : 0;
    this.strain += (near - this.strain) * (1 - Math.exp(-dt * 10));
    this.lastParry = parry;
    this.was = { blocking: p.blocking, action: p.action, stam };
    return ev;
  }
}

/** How long after the shield goes up a blow is parried (Game.ts hurtPlayer; Marks can only lengthen it). */
const PARRY_WINDOW = 0.22;

/** 1 as the shield goes up, 0 once a blow would only be blocked: what the glint on the shield shows. */
export const parryLight = (p: GuardInput) => (p.blocking ? Math.sqrt(Math.max(0, 1 - (p.blockT ?? 1) / PARRY_WINDOW)) : 0);

/** Gold is yours (parry, riposte); ember is the guard failing; soot edges it, so it shows on pale iron too. */
const GOLD = new THREE.Color(0xffdc82);
export const EMBER = new THREE.Color(0xff4a1c), SOOT = new THREE.Color(0x140a08);

/** A crack from rim to rim with two forks, in shield radii from the boss, in the order it spreads. */
export const CRACK: [number, number, number, number][] = [
  [0.08, 0.2, 0.3, 0.42], [0.3, 0.42, 0.2, 0.66], [0.2, 0.66, 0.42, 0.95],
  [-0.12, -0.18, -0.36, -0.3], [-0.36, -0.3, -0.42, -0.62], [-0.42, -0.62, -0.7, -0.8],
  [0.3, 0.42, 0.62, 0.36], [0.62, 0.36, 0.9, 0.52], [-0.36, -0.3, -0.72, -0.12], [-0.72, -0.12, -0.96, -0.2],
];
const RADIUS = 0.2;

const MOTES = 24, CAP = MOTES + 4 + CRACK.length * 2;
type Mote = { ember: boolean; x: number; y: number; z: number; vx: number; vy: number; vz: number; t: number; life: number; size: number };

/** Hangs a shield, its face on +z, on the left hand as its bearer sees it: from behind, the grip in its middle in the fist. */
export function hangShield(disc: THREE.Object3D) {
  disc.rotation.set(0, Math.PI - 0.45, 0);
  disc.position.set(0.015, -0.005, -0.045);
  disc.scale.setScalar(0.83);
  return disc;
}

/** Moves the two first-person hands for a shield, and throws the sparks. One extra draw, only while sparks fly. */
export class GuardView {
  readonly watch = new GuardWatch();
  readonly sparks: THREE.InstancedMesh;
  private motes: Mote[] = [];
  private n = 0;
  /** where the broken guard burns */
  private wreck = new THREE.Vector3();
  private face = new THREE.Vector3();
  private up = 0;
  private clock = 0;
  private m = new THREE.Matrix4();
  private q = new THREE.Quaternion();
  private at = new THREE.Vector3();
  private size = new THREE.Vector3();
  private axis = new THREE.Vector3(0, 0, 1);
  private left: THREE.Object3D;
  private right: THREE.Object3D;
  private weapon: THREE.Object3D;
  private shield: THREE.Object3D;

  constructor(scene: THREE.Object3D, left: THREE.Object3D, right: THREE.Object3D, weapon: THREE.Object3D, shield: THREE.Object3D) {
    this.left = left; this.right = right; this.weapon = weapon; this.shield = shield;
    const g = new THREE.CircleGeometry(0.5, 4); // a sliver of light once stretched
    this.sparks = new THREE.InstancedMesh(g, new THREE.MeshBasicMaterial({ transparent: true, depthTest: false, depthWrite: false }), CAP);
    this.sparks.frustumCulled = false;
    this.sparks.renderOrder = 9;
    this.sparks.setColorAt(0, GOLD);
    this.sparks.count = 0;
    this.sparks.visible = false;
    scene.add(this.sparks);
  }

  private burst(n: number, speed: number, size: number, life: number, ember = false) {
    for (let i = 0; i < n && this.motes.length < MOTES; i++) {
      const a = Math.random() * Math.PI * 2, v = speed * (0.35 + Math.random() * 0.65);
      this.motes.push({ ember, x: this.at.x, y: this.at.y, z: this.at.z, vx: Math.cos(a) * v, vy: Math.sin(a) * v + speed * 0.25, vz: -Math.random() * speed * 0.3, t: 0, life: life * (0.6 + Math.random() * 0.4), size: size * (0.6 + Math.random() * 0.6) });
    }
  }

  /** After the hands have their ordinary pose. `side` and `narrow` are the caller's screen fit. */
  pose(p: GuardInput, parry: number, dt: number, side: number, narrow: number, reduced: boolean) {
    const armed = this.shield.visible && this.shield.children.length > 0;
    const w = this.watch, ev = w.step(p, parry, dt);
    const L = this.left, R = this.right;
    this.clock += dt;
    this.up += ((p.blocking && armed ? 1 : 0) - this.up) * (1 - Math.exp(-dt * 20));
    if (armed) {
      const g = this.up, tremble = reduced ? 0 : Math.sin(this.clock * 31) * 0.004 * w.tired * g;
      const k = w.kick * w.kick * g;
      const swept = parry * parry * (reduced ? 0.4 : 1);
      // held low and to the left: the foe's face and weapon show over the rim, or no blow could be timed
      L.position.lerp(this.at.set(-0.36 * side, -0.41 - 0.08 * narrow, -0.56), g);
      L.rotation.x += (-0.3 - L.rotation.x) * g;
      L.rotation.y += (0.45 - L.rotation.y) * g;
      L.rotation.z += (0.3 - L.rotation.z) * g;
      // the fist has the grip, in the middle of the shield's back: hand and shield go up together
      L.position.add(this.at.set(-0.045 * g, 0.19 * g, -0.03 * g).applyEuler(L.rotation));
      // the sword waits on its own side instead of passing through the boards
      R.position.lerp(this.at.set(1.08 * side, -0.18 - 0.12 * narrow, -0.5), g);
      R.rotation.x += (-0.56 - R.rotation.x) * g;
      R.rotation.y += (0.2 - R.rotation.y) * g;
      R.rotation.z += (-0.2 - R.rotation.z) * g;
      // a blow drives it back at you; a tired arm lets it sink; a parry throws it out and across
      L.position.z += k * 0.09;
      L.position.y += -k * 0.035 - w.tired * 0.13 * g + tremble + swept * 0.09;
      L.position.x += swept * side * 0.55;
      L.position.z -= swept * 0.14;
      L.rotation.x += k * 0.2 - w.tired * 0.12 * g;
      L.rotation.z += -k * 0.1 - w.tired * 0.3 * g - swept * 0.55 + tremble * 3;
      if (w.broken > 0) {
        // flung wide and down, slow to come back
        const b = Math.sin(Math.min(1, w.broken / GUARD_BREAK_STAGGER) * Math.PI * 0.5);
        L.position.x -= b * side * 0.55;
        L.position.y -= b * 0.2;
        L.rotation.z += b * 0.9;
        R.position.y -= b * 0.07;
      }
    }
    // the opening: the sword draws back, ready, until the window shuts
    const ready = Math.min(1, w.open / 0.2) * (1 - parry * 0.6);
    if (w.open > 0) {
      R.position.y += ready * 0.05;
      R.position.z += ready * 0.05;
      R.rotation.x += ready * 0.22;
    }
    if (ev) {
      // where the shield (or the bare blade) met it
      if (armed) this.at.set(L.position.x + 0.08, L.position.y + 0.155, L.position.z + 0.03);
      else this.at.set(0, R.position.y + 0.25, -0.6);
      if (ev === "parry") this.burst(20, 1.5, 0.1, 0.42);
      else if (ev === "break") {
        // over the hotbar and under the foe's face, wherever the tired arm had sunk to
        this.at.set(-0.42 * side, -0.16, -0.56);
        this.wreck.copy(this.at);
        this.burst(16, 1.3, 0.11, 0.5, true);
      }
      else this.burst(7, 0.8, 0.06, 0.28);
    }
    this.fly(dt, ready, armed ? parryLight(p) * (1 - parry) : 0, armed ? w.strain * this.up : 0, reduced);
  }

  private fly(dt: number, ready: number, timed: number, strain: number, reduced: boolean) {
    this.n = 0;
    for (let i = this.motes.length - 1; i >= 0; i--) {
      const o = this.motes[i];
      if ((o.t += dt) >= o.life) { this.motes.splice(i, 1); continue; }
      o.vy -= dt * 3.2;
      o.x += o.vx * dt; o.y += o.vy * dt; o.z += o.vz * dt;
      const left = 1 - o.t / o.life;
      this.put(o.x, o.y, o.z, Math.atan2(o.vy, o.vx), o.size * (0.5 + left * 0.5), 0.014 * left, o.ember ? EMBER : GOLD);
    }
    if (ready > 0.05) {
      // a glint near the point of the blade for as long as the riposte is there to take
      this.right.updateMatrixWorld(true);
      this.at.set(0, 0.5, 0).applyMatrix4(this.weapon.matrixWorld);
      const { x, y, z } = this.at, s = ready * (0.75 + 0.25 * Math.sin(this.clock * 18));
      this.put(x, y, z, 0.3, 0.12 * s, 0.014 * s);
      this.put(x, y, z, 0.3 + Math.PI / 2, 0.07 * s, 0.012 * s);
    }
    if (this.shield.children.length && this.up > 0.05) {
      const face = this.shield.children[0];
      face.updateWorldMatrix(true, false);
      this.face.setFromMatrixPosition(face.matrixWorld);
    }
    const w = this.watch;
    if (strain > 0.05 && w.broken <= 0) this.crack(this.face.x, this.face.y, this.face.z, RADIUS, strain, reduced ? 1 : 0.8 + 0.2 * Math.sin(this.clock * (6 + strain * 10)), 0);
    if (w.broken > 0) {
      // hangs where the guard was and burns out as the stagger does: when it is gone you can move
      const t = w.broken / GUARD_BREAK_STAGGER, o = this.wreck;
      this.crack(o.x, o.y, o.z, RADIUS * 0.8, 1, 0.3 + t * 0.7, reduced ? 0 : (1 - t * t) * 0.15);
    }
    if (timed > 0.05) {
      // the same glint on the shield while a blow would be turned aside: light on the shield, parry; on the sword, strike
      const { x, y, z } = this.face;
      this.put(x, y, z, 0.3, 0.2 * timed, 0.015 * timed);
      this.put(x, y, z, 0.3 + Math.PI / 2, 0.12 * timed, 0.013 * timed);
    }
    this.sparks.count = this.n;
    this.sparks.visible = this.n > 0;
    if (this.n) this.sparks.instanceMatrix.needsUpdate = this.sparks.instanceColor!.needsUpdate = true;
  }

  /** `grown` 0 to 1 runs the crack out to the rim, `heat` is its width, `split` drives the pieces apart. */
  private crack(x: number, y: number, z: number, radius: number, grown: number, heat: number, split: number) {
    for (const [colour, wide] of [[SOOT, 0.03], [EMBER, 0.014]] as const)
      for (let i = 0; i < CRACK.length; i++) {
        const [ax, ay, bx, by] = CRACK[i], g = Math.min(1, grown * CRACK.length * 0.6 - (i % 6) * 0.9);
        if (g <= 0) continue;
        const dx = (bx - ax) * g, dy = (by - ay) * g, s = radius * (1 + split * 2);
        this.put(x + (ax + dx / 2) * s, y + (ay + dy / 2) * s, z, Math.atan2(dy, dx), Math.hypot(dx, dy) * radius * 1.25, wide * heat, colour);
      }
  }

  private put(x: number, y: number, z: number, roll: number, long: number, wide: number, colour = GOLD) {
    const i = this.n++;
    this.sparks.setColorAt(i, colour);
    this.sparks.setMatrixAt(i, this.m.compose(this.at.set(x, y, z), this.q.setFromAxisAngle(this.axis, roll), this.size.set(long, wide, 1)));
  }

  dispose() {
    this.sparks.geometry.dispose();
    (this.sparks.material as THREE.Material).dispose();
    this.sparks.dispose();
  }
}
