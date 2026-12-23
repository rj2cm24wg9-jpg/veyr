import * as THREE from "three";
import { doing } from "./doing";
import { Poser, buildRealisticHuman, poseHuman, type HumanAction, type HumanLook, type Rig } from "../engine/rig";
import type { PlayerState } from "./env";
import type { ZoneId } from "../data/zones";
import { shieldSent, weaponModel } from "./weapons";
import { REAL_SKIN_URL, RealSkin, realSkinOn } from "../engine/realskin";
import { clone as cloneSkinnedModel } from "three/examples/jsm/utils/SkeletonUtils.js";
import { loadGobkit } from "./gobkit";
import { armourFromCode } from "./gear";
import { type ModelActor, dressAdventurer, loadMeshyPlayer, makeMeshyPlayer, poseAdventurer, poseMeshyPlayer } from "../engine/models";

/** What a client sends about its own player every tick. */
export type NetPlayer = {
  x: number;
  z: number;
  y: number;
  yw: number;
  /** action, its progress (0..1, or seconds while dead), its duration, and a counter that changes per new action */
  a: HumanAction;
  at: number;
  du: number;
  ac: number;
  /** ground speed and sprinting */
  mv: number;
  sp: number;
  b: number;
  d: number;
  /** zone */
  zn: ZoneId;
  /** wears the hound bell */
  cm?: number;
  hp: number;
  mh: number;
  w: string;
  sh: number;
  /** worn armour (play/gear.ts armourCode) */
  ar?: string;
  /** pieces that matter to a boss (bosses/shift-kit.ts) */
  kt?: string;
};

/**
 * Metres from the eye. Flat ground foreshortens to a sliver a little way off, so between the two GROW marks the ring widens and
 * brightens; up close it stays small and soft. Then it fades out, and someone who is down keeps theirs much further.
 */
const RING_GROW_FROM = 7;
const RING_GROW_TO = 18;
const RING_GROW = 1.1;
const RING_FADE = 22;
const RING_FAR = 36;
const RING_FADE_DOWN = 32;
const RING_FAR_DOWN = 52;
const RING_AMBER = 0xffb257;
const RING_DOWN = 0xd9533a;
/** seconds the tag of a job stays after its last swing, so that it does not flicker between presses */
const DOING_LINGER = 1.2;

/**
 * One ring, soft at both edges, with a notch ahead of it for the way its owner faces: flat on the ground, +z forward, 1 draw.
 * Colour is white with the softness in the alpha, so each player's material gives it its warmth.
 */
function ringShape() {
  const pos: number[] = [];
  const col: number[] = [];
  const at = (r: number, a: number, alpha: number) => {
    pos.push(Math.sin(a) * r, 0, Math.cos(a) * r);
    col.push(1, 1, 1, alpha);
  };
  const bands: [number, number][] = [[0.4, 0], [0.5, 1], [0.64, 1], [0.76, 0]];
  const n = 40;
  for (let i = 0; i < n; i++) {
    const a = (i / n) * Math.PI * 2;
    const b = ((i + 1) / n) * Math.PI * 2;
    for (let j = 0; j + 1 < bands.length; j++) {
      const [r, x] = bands[j];
      const [q, y] = bands[j + 1];
      at(r, a, x); at(q, a, y); at(q, b, y);
      at(r, a, x); at(q, b, y); at(r, b, x);
    }
  }
  at(1.14, 0, 1); at(0.78, -0.32, 0.85); at(0.78, 0.32, 0.85);
  const g = new THREE.BufferGeometry();
  g.setAttribute("position", new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute("color", new THREE.Float32BufferAttribute(col, 4));
  return g;
}
const ringGeometry = ringShape();
const _eye = new THREE.Vector3();
const _at = new THREE.Vector3();

/** The mesh fades itself as it is drawn, by how far the camera is from it: nothing to work out for those nobody is looking at. */
function ring() {
  const m = new THREE.MeshBasicMaterial({ color: RING_AMBER, vertexColors: true, transparent: true, depthWrite: false, side: THREE.DoubleSide, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2 });
  const mesh = new THREE.Mesh(ringGeometry, m);
  mesh.name = "peer-ring";
  mesh.onBeforeRender = (_r, _s, camera) => {
    const d = _eye.setFromMatrixPosition(camera.matrixWorld).distanceTo(_at.setFromMatrixPosition(mesh.matrixWorld));
    mesh.userData.eye = camera; // kept: this hook only runs while the ring is on screen, the tag needs the distance always
    const down = !!mesh.userData.down;
    const grow = THREE.MathUtils.smoothstep(d, RING_GROW_FROM, RING_GROW_TO);
    m.opacity = THREE.MathUtils.lerp(down ? 0.9 : 0.7, 0.95, grow) * (1 - THREE.MathUtils.smoothstep(d, down ? RING_FADE_DOWN : RING_FADE, down ? RING_FAR_DOWN : RING_FAR));
    // this frame's matrix is read after this hook, so the new size shows at once
    mesh.scale.set(1 + RING_GROW * grow, 1, 1 + RING_GROW * grow);
    mesh.updateMatrixWorld();
  };
  return mesh;
}

type Sample = { t: number; x: number; z: number; y: number; yaw: number };

/**
 * Another player as this client sees them: the rig built from their saved look, moved along a
 * short buffer of their recent positions (drawn ~1.5 ticks in the past so motion stays smooth
 * through network jitter), with their current action, weapon and a nameplate.
 */
export class RemotePlayer {
  rig: Rig;
  poser: Poser;
  state: PlayerState;
  plate: HTMLDivElement;
  seen = 0;
  net: NetPlayer | null = null;
  private buf: Sample[] = [];
  private gap = 100;
  private action: HumanAction = "none";
  private at = 0;
  private dur = 1;
  private ac = -1;
  private phase = 0;
  private weapon = "";
  private shield = 0;
  /** the hero worn over the armoured body; a plain hero model would hide the armour */
  private skin: RealSkin | null = null;
  private held: THREE.Object3D | null = null;
  private off: THREE.Object3D | null = null;
  private armour = "";
  private actor: ModelActor | null = null;
  /** the ring on the ground; it hangs beside the body, which is rebuilt and hidden under it as armour and models change */
  private ring = ring();
  /** the tag above the nameplate naming the job they are at, and the seconds it has left */
  private tag = document.createElement("em");
  private busy = 0;

  constructor(public cid: string, public charId: string, public name: string, private look: HumanLook, private body: number, private parent: (zone: ZoneId) => THREE.Object3D | null, overlay: HTMLElement) {
    this.rig = buildRealisticHuman(look);
    this.poser = new Poser(this.rig);
    this.state = { x: 0, y: 0, z: 0, yaw: 0, hp: 100, maxHp: 100, iframe: 0, blocking: false, blockT: 0, shield: false, dead: false, zone: "over", cid };
    this.rig.group.visible = false;
    parent("over")?.add(this.rig.group);
    this.plate = document.createElement("div");
    this.plate.className = "vm-plate";
    this.plate.innerHTML = `<span></span><i><b></b></i>`;
    (this.plate.firstChild as HTMLElement).textContent = name;
    this.tag.className = "vm-doing";
    // hung above the plate, so the name and health bar stay where they were; between them in the page, as Game takes the
    // plate's last child for the health bar
    this.tag.style.cssText = "display:none;position:absolute;left:50%;bottom:100%;transform:translateX(-50%);margin-bottom:2px;padding:1px 8px;" +
      "border-radius:9px;border:1px solid rgba(201,160,90,.6);background:rgba(24,19,14,.8);color:#f0d9a0;font-size:11px;font-style:normal;line-height:1.5;letter-spacing:.04em;white-space:nowrap";
    this.plate.insertBefore(this.tag, this.plate.lastChild);
    this.plate.style.display = "none";
    overlay.appendChild(this.plate);
    this.dress();
  }

  /** The modelled body takes over from the code-built one once it has loaded.
   *  MESHY-21: remote players wear the same Meshy hero as the local player;
   *  the KayKit adventurer is the fallback if the hero GLB fails to load. */
  private dress() {
    const rig = this.rig;
    this.actor?.root.parent?.remove(this.actor.root);
    this.actor?.dispose();
    this.actor = null;
    this.skin?.dispose();
    this.skin = null;
    if (/[a-z]/.test(this.armour) && realSkinOn()) {
      // as the local player is dressed (Game.ts buildPlayer): weapon and shield stay on the rig, the skin adopts them
      void loadGobkit(REAL_SKIN_URL).then((t) => {
        if (this.rig !== rig) return;
        const model = cloneSkinnedModel(t.scene);
        model.traverse((o) => {
          const m = o as THREE.Mesh;
          if (!m.isMesh) return;
          m.geometry.userData.owner = "shared";
          for (const mat of Array.isArray(m.material) ? m.material : [m.material]) mat.userData.owner = "shared";
        });
        this.skin = new RealSkin(rig, model);
      }, () => {});
      return;
    }
    const kaykit = () => {
      dressAdventurer(this.body, this.look, armourFromCode(this.armour || undefined)).then((a) => {
        if (this.rig !== rig) { a.dispose(); return; }
        for (const c of rig.group.children) c.visible = false;
        rig.group.add(a.root);
        this.actor = a;
        this.held?.parent?.remove(this.held);
        this.off?.parent?.remove(this.off);
        this.held = this.off = null;
        this.weapon = "";
        this.shield = 0;
        if (this.net) this.gear(this.net);
      }, () => {});
    };
    loadMeshyPlayer().then((tpl) => {
      if (this.rig !== rig) return;
      const a = makeMeshyPlayer(tpl);
      for (const c of rig.group.children) c.visible = false;
      rig.group.add(a.root);
      this.actor = a;
      this.held?.parent?.remove(this.held);
      this.off?.parent?.remove(this.off);
      this.held = this.off = null;
      this.weapon = "";
      this.shield = 0;
      if (this.net) this.gear(this.net);
    }, kaykit);
  }

  private gear(n: NetPlayer) {
    const k = this.actor ? 1 / this.actor.root.scale.x : 1;
    if (n.w !== this.weapon) {
      this.weapon = n.w;
      if (this.held) this.held.parent?.remove(this.held);
      this.held = null;
      if (n.w && n.w !== "wpn_fists") {
        this.held = weaponModel(n.w);
        this.held.scale.multiplyScalar(k);
        (this.actor?.handR ?? this.rig.sockets.gripR).add(this.held);
      }
    }
    const sh = n.sh ? n.sh : 0;
    if (sh !== this.shield) {
      this.shield = sh;
      if (this.off) this.off.parent?.remove(this.off);
      this.off = null;
      if (sh) {
        this.off = weaponModel(shieldSent(sh));
        this.off.rotation.set(0, Math.PI / 2, 0);
        if (this.actor?.handL) {
          this.off.scale.multiplyScalar(k);
          this.actor.handL.add(this.off);
        } else {
          this.off.position.set(0.06, 0.05, -0.1);
          (this.skin?.holder("foreL") ?? this.rig.bones.foreL).add(this.off);
        }
      }
    }
  }

  /** True while this player is sending (a locked phone stops sending). */
  live(now: number) {
    return !!this.net && now - this.seen < 6000;
  }

  apply(n: NetPlayer, now: number) {
    if (this.seen) this.gap += (Math.min(400, now - this.seen) - this.gap) * 0.2;
    this.seen = now;
    const zoneChanged = !this.net || this.net.zn !== n.zn;
    this.net = n;
    if (zoneChanged) {
      this.buf.length = 0;
      this.rig.group.parent?.remove(this.rig.group);
      this.parent(n.zn)?.add(this.rig.group);
    }
    const last = this.buf[this.buf.length - 1];
    if (last && Math.hypot(last.x - n.x, last.z - n.z) > 12) this.buf.length = 0;
    this.buf.push({ t: now, x: n.x, z: n.z, y: n.y, yaw: n.yw });
    if (this.buf.length > 24) this.buf.shift();
    if (n.ac !== this.ac || n.a !== this.action) {
      this.ac = n.ac;
      this.action = n.a;
      this.at = n.at;
      this.dur = Math.max(0.05, n.du);
      const job = doing(this.action, this.dur);
      if (job) {
        this.tag.textContent = job;
        this.busy = this.dur + DOING_LINGER;
      } else if (this.action === "none") this.busy = Math.min(this.busy, DOING_LINGER); // done, or broken off
      else this.busy = 0; // they have turned to something else
    }
    if ((n.ar ?? "") !== this.armour) {
      // armour is part of the body mesh: rebuild it, then hang the weapon and shield again
      this.armour = n.ar ?? "";
      const old = this.rig.group;
      this.rig = buildRealisticHuman({ ...this.look, armour: armourFromCode(n.ar), keepArmour: true });
      this.poser = new Poser(this.rig);
      this.rig.group.position.copy(old.position);
      this.rig.group.rotation.y = old.rotation.y;
      this.rig.group.visible = old.visible;
      old.parent?.add(this.rig.group);
      old.parent?.remove(old);
      this.held = this.off = null;
      this.weapon = "";
      this.shield = 0;
      this.dress();
    }
    this.gear(n);
    const s = this.state;
    s.hp = n.hp;
    s.maxHp = n.mh;
    s.dead = !!n.d;
    s.zone = n.zn;
    s.calm = !!n.cm;
    s.main = n.w;
    s.kit = n.kt;
    s.blocking = !!n.b;
    s.shield = !!n.sh;
  }

  /** Position `delay` ms in the past, between the two samples around it. */
  private sample(now: number): Sample | null {
    const b = this.buf;
    if (!b.length) return null;
    const delay = Math.min(450, Math.max(110, this.gap * 1.6));
    const rt = now - delay;
    if (rt <= b[0].t) return b[0];
    for (let i = 0; i < b.length - 1; i++) {
      const a = b[i];
      const c = b[i + 1];
      if (rt >= a.t && rt <= c.t) {
        const k = (rt - a.t) / Math.max(1, c.t - a.t);
        const dy = Math.atan2(Math.sin(c.yaw - a.yaw), Math.cos(c.yaw - a.yaw));
        return { t: rt, x: a.x + (c.x - a.x) * k, z: a.z + (c.z - a.z) * k, y: a.y + (c.y - a.y) * k, yaw: a.yaw + dy * k };
      }
    }
    // starved: hold the newest sample (a short pause reads better than a wrong guess)
    return b[b.length - 1];
  }

  update(dt: number, now: number, time: number, localZone: ZoneId) {
    const n = this.net;
    const g = this.rig.group;
    if (!n || !this.live(now)) {
      g.visible = false;
      this.ring.visible = false;
      return;
    }
    const s = this.sample(now);
    if (!s) return;
    const ox = this.state.x;
    const oz = this.state.z;
    // the world runner needs everyone's position, whichever zone it is looking at
    this.state.x = s.x;
    this.state.z = s.z;
    this.state.y = s.y;
    this.state.yaw = s.yaw;
    // the zone may have been built here after this player went into it
    if (!g.parent && n.zn === localZone) this.parent(n.zn)?.add(g);
    g.visible = n.zn === localZone && !!g.parent;
    this.ring.visible = g.visible;
    this.busy = Math.max(0, this.busy - dt);
    const doingNow = this.busy > 0 && !this.state.dead;
    this.tag.style.display = doingNow ? "" : "none";
    // it thins and goes with distance just as the ring under them does
    const eye = this.ring.userData.eye as THREE.Camera | undefined;
    const off = eye ? _eye.setFromMatrixPosition(eye.matrixWorld).distanceTo(_at.set(s.x, s.y, s.z)) : 0;
    if (doingNow) this.tag.style.opacity = (1 - THREE.MathUtils.smoothstep(off, RING_FADE, RING_FAR)).toFixed(2);
    if (!g.visible) return;
    g.position.set(s.x, s.y, s.z);
    g.rotation.y = s.yaw;
    if (this.ring.parent !== g.parent) g.parent!.add(this.ring);
    // just clear of the ground they stand on
    this.ring.position.set(s.x, s.y + 0.06, s.z);
    this.ring.rotation.y = s.yaw;
    this.ring.userData.down = this.state.dead;
    (this.ring.material as THREE.MeshBasicMaterial).color.setHex(this.state.dead ? RING_DOWN : RING_AMBER);
    const speed = dt > 0 ? Math.min(9, Math.hypot(s.x - ox, s.z - oz) / dt) : 0;
    this.phase += (speed / (n.sp ? 1.6 : 1.15)) * dt * Math.PI;
    if (this.action === "dead") this.at += dt;
    else if (this.action !== "none") {
      this.at = Math.min(1, this.at + dt / this.dur);
      if (this.at >= 1 && this.action !== "charge") this.action = "none";
    }
    const hp = {
      t: time, move: (speed / 4.2) * (n.sp ? 1.45 : 1), phase: this.phase, action: this.action, at: this.at,
      block: !!n.b && this.action === "none", armed: !!n.w && n.w !== "wpn_fists",
    };
    if (this.actor) (this.actor.meshy ? poseMeshyPlayer : poseAdventurer)(this.actor, hp, dt);
    else poseHuman(this.poser, hp, dt);
    this.skin?.sync();
  }

  remove() {
    this.skin?.dispose();
    this.skin = null;
    this.rig.group.parent?.remove(this.rig.group);
    this.plate.remove();
    this.ring.parent?.remove(this.ring);
    (this.ring.material as THREE.Material).dispose();
  }
}
