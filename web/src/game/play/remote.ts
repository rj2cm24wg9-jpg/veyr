import type * as THREE from "three";
import { clone as cloneSkinnedModel } from "three/examples/jsm/utils/SkeletonUtils.js";
import { Poser, buildRealisticHuman, poseHuman, type HumanAction, type HumanLook, type Rig } from "../engine/rig";
import type { PlayerState } from "./env";
import type { ZoneId } from "../data/zones";
import { weaponModel } from "./weapons";
import { armourFromCode } from "./gear";
import { type ModelActor, dressAdventurer, poseAdventurer } from "../engine/models";
import { REAL_SKIN_URL, RealSkin } from "../engine/realskin";
import { strideAmp } from "../engine/procedural-locomotion";
import { ITEMS } from "../data/items";
import { backSocket, dressWeapon, heldSide, loadShield } from "./held";
import { stowedWeaponId } from "../systems/hotbar";
import { loadGobkit } from "./gobkit";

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
  /** 0 for no shield; any other number is a shield (a newer client may say which one) */
  sh: number;
  /** worn armour (play/gear.ts armourCode) */
  ar?: string;
  /** the weapon on their back, "" for none; clients that do not send it leave it to be told from what they put away */
  bk?: string;
};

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
  /** weapons they have put away, the latest first: the first of them is on their back */
  private away: string[] = [];
  private stowed = "";
  private back: THREE.Object3D | null = null;
  private held: THREE.Object3D | null = null;
  private off: THREE.Object3D | null = null;
  private armour = "";
  private actor: ModelActor | null = null;
  private skin: RealSkin | null = null;
  private gone = false;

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
    this.plate.style.display = "none";
    overlay.appendChild(this.plate);
    this.dress();
  }

  /**
   * The modelled body takes over from the code-built one once it has loaded: the same hero skin the local player wears
   * (engine/realskin.ts), so worn armour, held items and moves look to others as they do to the player who has them.
   * The KayKit adventurer is the fallback if the hero cannot be loaded.
   */
  private dress() {
    const rig = this.rig;
    this.actor?.root.parent?.remove(this.actor.root);
    this.actor?.dispose();
    this.actor = null;
    this.shed();
    const kaykit = () => {
      dressAdventurer(this.body, this.look, armourFromCode(this.armour || undefined)).then((a) => {
        if (this.gone || this.rig !== rig) { a.dispose(); return; }
        for (const c of rig.group.children) c.visible = false;
        rig.group.add(a.root);
        this.actor = a;
        this.rehang();
      }, () => {});
    };
    loadGobkit(REAL_SKIN_URL).then((t) => {
      if (this.gone || this.rig !== rig) return;
      const model = cloneSkinnedModel(t.scene);
      model.traverse((o) => {
        const m = o as THREE.Mesh;
        if (!m.isMesh) return;
        m.geometry.userData.owner = "shared";
        for (const mat of Array.isArray(m.material) ? m.material : [m.material]) mat.userData.owner = "shared";
      });
      this.skin = new RealSkin(rig, model);
      // the code-built body draws no triangles now; off every layer it is not even sent to the GPU, while what hangs on it is
      rig.mesh.layers.disableAll();
      this.rehang();
    }, kaykit);
  }

  /** Takes the hero skin off and frees what was made for this player alone (its geometry is shared until armour tucks it). */
  private shed() {
    this.skin?.root.traverse((o) => {
      const m = o as THREE.SkinnedMesh;
      if (m.isSkinnedMesh && m.geometry.userData.armourTuck) m.geometry.dispose();
    });
    this.skin?.dispose();
    this.skin = null;
  }

  /** Hangs the weapon and shield again, on the body now worn. */
  private rehang() {
    this.empty();
    if (this.net) this.gear(this.net);
  }

  /** Empties both hands. */
  private empty() {
    this.held?.parent?.remove(this.held);
    this.off?.parent?.remove(this.off);
    this.back?.parent?.remove(this.back);
    this.held = this.off = this.back = null;
    this.weapon = this.stowed = "";
    this.shield = 0;
  }

  /** Frees a code-built body nobody wears any more: each change of armour makes a new one. Its materials are shared. */
  private scrap(group: THREE.Object3D) {
    group.getObjectByName("human-lod")?.traverse((o) => { if ((o as THREE.Mesh).isMesh) (o as THREE.Mesh).geometry.dispose(); });
  }

  private gear(n: NetPlayer) {
    const k = this.actor ? 1 / this.actor.root.scale.x : 1;
    if (n.w !== this.weapon) {
      if (this.weapon) this.away = [this.weapon, ...this.away.filter((id) => id !== this.weapon)].slice(0, 4);
      this.weapon = n.w;
      if (this.held) this.held.parent?.remove(this.held);
      this.held = null;
      const w = ITEMS[n.w];
      if (w && n.w !== "wpn_fists") {
        const held = weaponModel(n.w);
        held.scale.multiplyScalar(k);
        this.held = held;
        const side = heldSide(w);
        ((side === "L" ? this.actor?.handL : this.actor?.handR) ?? this.rig.sockets["grip" + side]).add(held);
        dressWeapon(held, w, () => this.held === held, (model) => {
          model.scale.setScalar(k);
          this.held = model;
        });
      }
    }
    // the same choice the wearer's own game makes from their hotbar: a weapon before a tool, never what is in the hand
    const stowed = (!this.skin ? null : stowedWeaponId(n.bk === undefined ? this.away : [n.bk], n.w)) ?? "";
    if (stowed !== this.stowed) {
      this.stowed = stowed;
      this.back?.parent?.remove(this.back);
      this.back = null;
      if (stowed) {
        const back = weaponModel(stowed);
        back.name = "stowed:" + stowed;
        this.back = back;
        backSocket(this.rig).add(back);
        dressWeapon(back, ITEMS[stowed], () => this.back === back, (model) => { this.back = model; });
      }
    }
    const sh = Number(n.sh) || 0;
    if (sh !== this.shield) {
      this.shield = sh;
      if (this.off) this.off.parent?.remove(this.off);
      this.off = null;
      if (this.shield) {
        const hang = (o: THREE.Object3D) => {
          o.scale.multiplyScalar(k);
          this.off = o;
          (this.actor?.handL ?? this.skin?.holder("foreL") ?? this.rig.bones.foreL).add(o);
        };
        const off = weaponModel("shield");
        off.rotation.set(0, Math.PI / 2, 0);
        if (!this.actor?.handL) off.position.set(0.06, 0.05, -0.1);
        hang(off);
        void loadShield({ id: "", family: "shield", moveset: "shield" }).then((model) => {
          if (!model || this.off !== off) return;
          if (this.actor?.handL) model.position.set(0, 0, 0);
          off.parent?.remove(off);
          hang(model);
        });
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
      this.empty();
      this.shed();
      this.scrap(old);
      this.dress();
    }
    this.gear(n);
    const s = this.state;
    s.hp = n.hp;
    s.maxHp = n.mh;
    s.dead = !!n.d;
    s.zone = n.zn;
    s.calm = !!n.cm;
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
    if (!g.visible) return;
    g.position.set(s.x, s.y, s.z);
    g.rotation.y = s.yaw;
    const speed = dt > 0 ? Math.min(9, Math.hypot(s.x - ox, s.z - oz) / dt) : 0;
    this.phase += (speed / (n.sp ? 1.6 : 1.15)) * dt * Math.PI;
    if (this.action === "dead") this.at += dt;
    else if (this.action !== "none") {
      this.at = Math.min(1, this.at + dt / this.dur);
      if (this.at >= 1 && this.action !== "charge") this.action = "none";
    }
    const family = ITEMS[n.w]?.family;
    const hp = {
      t: time, move: (speed / 4.2) * (n.sp ? 1.45 : 1), phase: this.phase, action: this.action, at: this.at,
      block: !!n.b && this.action === "none", armed: !!n.w && n.w !== "wpn_fists",
      style: family === "bow" || family === "staff" ? family : undefined, plant: strideAmp(speed, !!n.sp),
    } as const;
    if (this.actor) poseAdventurer(this.actor, hp, dt);
    else poseHuman(this.poser, hp, dt);
    this.skin?.sync();
  }

  remove() {
    this.gone = true;
    this.empty();
    this.shed();
    this.actor?.dispose();
    this.actor = null;
    this.scrap(this.rig.group);
    this.rig.group.parent?.remove(this.rig.group);
    this.plate.remove();
  }
}
