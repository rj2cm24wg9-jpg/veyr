import type * as THREE from "three";
import { Poser, buildRealisticHuman, poseHuman, type HumanAction, type HumanLook, type Rig } from "../engine/rig";
import type { PlayerState } from "./env";
import type { ZoneId } from "../data/zones";
import { shieldSent, weaponModel } from "./weapons";
import { REAL_SKIN_URL, RealSkin, realSkinOn } from "../engine/realskin";
import { clone as cloneSkinnedModel } from "three/examples/jsm/utils/SkeletonUtils.js";
import { loadGobkit } from "./gobkit";
import { armourFromCode } from "./gear";
import { heroModelUrl } from "../heroes";
import { dyeArcher, dyeHero } from "../engine/hero-dye";
import { resolveWeapons01Held, weapons01Url } from "../engine/weapons01";
import { type ModelActor, dressAdventurer, loadModel, loadMeshyPlayer, makeMeshyPlayer, poseAdventurer, poseMeshyPlayer } from "../engine/models";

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

type Sample = { t: number; x: number; z: number; y: number; yaw: number };

/** A clone of a loaded body whose geometry and materials belong to the model cache, so clearing one player never frees them. */
function sharedClone(scene: THREE.Object3D): THREE.Object3D {
  const model = cloneSkinnedModel(scene);
  model.traverse((o) => {
    const m = o as THREE.Mesh;
    if (!m.isMesh) return;
    m.geometry.userData.owner = "shared";
    for (const mat of Array.isArray(m.material) ? m.material : [m.material]) mat.userData.owner = "shared";
  });
  return model;
}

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
  /** the modelled body over the procedural rig: the hero worn under real armour, or (CHAR-WARRIOR-01) a roster hero's own body */
  private skin: RealSkin | null = null;
  private held: THREE.Object3D | null = null;
  private off: THREE.Object3D | null = null;
  private armour = "";
  private actor: ModelActor | null = null;
  /** the modelled body file in use (test hook) */
  private bodyUrl = "";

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

  /** The modelled body takes over from the code-built one once it has loaded.
   *  MESHY-21: remote players wear the same Meshy hero as the local player;
   *  the KayKit adventurer is the fallback if the hero GLB fails to load. */
  private dress() {
    const rig = this.rig;
    this.actor?.root.parent?.remove(this.actor.root);
    this.actor?.dispose();
    this.actor = null;
    // CHAR-HEROES: a roster hero is seen as their own body, as they see themselves; the shared
    // models would make every hero the same archer. Weapon and shield hang on the rig's sockets.
    this.skin?.dispose();
    this.skin = null;
    if (this.look.roster) {
      for (const c of this.rig.group.children) c.visible = true;
      if (this.net) this.gear(this.net);
      // CHAR-WARRIOR-01: a hero with modelled bodies is seen in the one for its armour, as its player sees it
      const models = this.look.models;
      if (models) {
        const url = heroModelUrl(models, armourFromCode(this.armour || undefined));
        void loadGobkit(url).then((t) => {
          if (this.rig !== rig || this.skin) return;
          this.bodyUrl = url;
          // the shield hangs on the forearm bone; let the skin's anchor carry it with the rest
          const model = sharedClone(t.scene);
          dyeHero(model, this.look);
          this.skin = new RealSkin(rig, model, { armour: false, keepTorso: true });
        }, () => {});
      }
      return;
    }
    if (/[a-z]/.test(this.armour) && realSkinOn()) {
      // as the local player is dressed (Game.ts buildPlayer): weapon and shield stay on the rig, the skin adopts them
      void loadGobkit(REAL_SKIN_URL).then((t) => {
        if (this.rig !== rig) return;
        const model = sharedClone(t.scene);
        dyeArcher(model, this.look);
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
      dyeArcher(a.root, this.look);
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
        const held = weaponModel(n.w);
        held.scale.multiplyScalar(k);
        (this.actor?.handR ?? this.rig.sockets.gripR).add(held);
        this.held = held;
        // CHAR-WARRIOR-01: the textured held model the player sees on themselves (Game.ts dressWeapon), swapped in once
        // loaded. Right-hand weapons only: bows go in the left hand there, and remote players hold everything right.
        const fit = resolveWeapons01Held({ id: n.w });
        if (fit && fit.hand !== "L") {
          void loadModel(weapons01Url(fit.file)).then((tpl) => {
            const parent = held.parent;
            if (this.held !== held || !parent) return;
            const model = tpl.scene.clone(true);
            // dressWeapon's wrapper (uniform scale k) folded into the clone's own transform
            model.rotation.set(...fit.fit.rot);
            model.scale.setScalar(fit.fit.scale * k);
            model.position.set(fit.fit.at[0] * k, fit.fit.at[1] * k, fit.fit.at[2] * k);
            model.traverse((o) => { if ((o as THREE.Mesh).isMesh) o.castShadow = true; });
            parent.remove(held);
            parent.add(model);
            this.held = model;
          }, () => {});
        }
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
  /** test hook: what this peer is seen wearing and holding; heldTextured says the held weapon is the modelled one */
  gearInfo() {
    let heldTextured = false;
    this.held?.traverse((o) => {
      const m = (o as THREE.Mesh).material as THREE.MeshStandardMaterial | THREE.MeshStandardMaterial[] | undefined;
      if (m) for (const x of Array.isArray(m) ? m : [m]) if (x.map) heldTextured = true;
    });
    let shown = !!this.held;
    for (let o: THREE.Object3D | null = this.held; o; o = o.parent) if (!o.visible) shown = false;
    const at = this.held ? this.held.matrixWorld.elements : null, body = this.rig.group.matrixWorld.elements;
    const off = at ? [12, 13, 14].map((i) => Math.round((at[i] - body[i]) * 100) / 100) : null;
    return { weapon: this.weapon, shield: this.shield, armour: this.armour, hero: !!this.look.roster, heroBody: !!this.skin, heldTextured, heldShown: shown, heldOffset: off, bodyUrl: this.bodyUrl };
  }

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
  }
}
