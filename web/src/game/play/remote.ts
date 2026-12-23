import * as THREE from "three";
import { Poser, buildRealisticHuman, poseHuman, type HumanAction, type HumanLook, type Rig } from "../engine/rig";
import type { PlayerState } from "./env";
import type { ZoneId } from "../data/zones";
import { weaponModel } from "./weapons";
import { armourFromCode } from "./gear";
import { type ModelActor, dressAdventurer, loadModel, poseAdventurer } from "../engine/models";
import { loadHero, wearHero } from "../engine/hero";
import { lowTier } from "../engine/lowTier";
import { meshy18Url, resolveMeshy18Held } from "../engine/meshy18";
import { advanceHumanGait, strideAmp } from "../engine/procedural-locomotion";
import type { RealSkin } from "../engine/realskin";
import { resolveWeapons01Held, weapons01Url } from "../engine/weapons01";
import { PLAY_ITEMS as ITEMS } from "../data/items";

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
  private shield = false;
  private held: THREE.Object3D | null = null;
  private off: THREE.Object3D | null = null;
  private armour = "";
  /** the KayKit stand-in, only when the hero could not be loaded */
  private actor: ModelActor | null = null;
  private skin: RealSkin | null = null;
  private gone = false;

  constructor(public cid: string, public charId: string, public name: string, private look: HumanLook, private body: number, private parent: (zone: ZoneId) => THREE.Object3D | null, overlay: HTMLElement) {
    this.rig = buildRealisticHuman({ ...look, keepArmour: true });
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

  /** The modelled body takes over from the code-built one once it has loaded: the same hero, armour, gear and
   *  movement the local player has (engine/hero.ts). The KayKit adventurer stands in if the hero cannot be loaded. */
  private dress() {
    const rig = this.rig, look = { ...this.look, armour: armourFromCode(this.armour || undefined) };
    this.actor?.root.parent?.remove(this.actor.root);
    this.actor?.dispose();
    this.actor = null;
    this.skin?.dispose();
    this.skin = null;
    const regear = () => {
      this.held?.parent?.remove(this.held);
      this.off?.parent?.remove(this.off);
      this.held = this.off = null;
      this.weapon = "";
      this.shield = false;
      if (this.net) this.gear(this.net);
    };
    const kaykit = () => {
      dressAdventurer(this.body, this.look, look.armour).then((a) => {
        if (this.rig !== rig || this.gone) { a.dispose(); return; }
        for (const c of rig.group.children) c.visible = false;
        rig.group.add(a.root);
        this.actor = a;
        regear();
      }, () => {});
    };
    // nobody sees the code-built body while the hero loads, unless the network is slow
    const wait = [...rig.group.children].filter((c) => c.visible), show = () => { for (const c of wait) c.visible = true; };
    for (const c of wait) c.visible = false;
    const slow = setTimeout(show, 2500);
    loadHero(look.armour).finally(() => { clearTimeout(slow); show(); }).then(({ tpl, kit }) => {
      if (this.rig !== rig || this.gone) return;
      this.skin = wearHero(rig, tpl, look, { kit, low: lowTier() });
      regear();
    }, kaykit);
  }

  /** Swaps the code-built stand-in for the modelled weapon or shield once it has loaded, if it is still the one held. */
  private model(slot: "held" | "off", url: string, place: (model: THREE.Object3D, k: number) => THREE.Object3D) {
    const stand = this[slot]!;
    void loadModel(url).then((tpl) => {
      const parent = stand.parent;
      if (this[slot] !== stand || !parent) return;
      const body = tpl.scene.clone(true);
      body.traverse((o) => { const m = o as THREE.Mesh; if (m.isMesh) m.castShadow = m.receiveShadow = true; });
      const g = place(body, this.actor ? 1 / this.actor.root.scale.x : 1);
      parent.remove(stand);
      parent.add(g);
      this[slot] = g;
    }, () => {});
  }

  private gear(n: NetPlayer) {
    const k = this.actor ? 1 / this.actor.root.scale.x : 1;
    if (n.w !== this.weapon) {
      this.weapon = n.w;
      if (this.held) this.held.parent?.remove(this.held);
      this.held = null;
      const w = ITEMS[n.w];
      this.skin?.onBow(w?.family === "bow");
      if (n.w && n.w !== "wpn_fists") {
        const model = w ? resolveWeapons01Held(w) : null;
        // a bow is held in the left hand, everything else in the right
        const left = model?.hand === "L";
        this.held = weaponModel(n.w);
        this.held.scale.multiplyScalar(k);
        ((left ? this.actor?.handL : this.actor?.handR) ?? this.rig.sockets[left ? "gripL" : "gripR"]).add(this.held);
        if (model) this.model("held", weapons01Url(model.file), (body, scale) => {
          body.rotation.set(...model.fit.rot);
          body.scale.setScalar(model.fit.scale);
          body.position.set(...model.fit.at);
          const g = new THREE.Group();
          g.add(body);
          g.scale.setScalar(scale);
          return g;
        });
      }
    }
    if (!!n.sh !== this.shield) {
      this.shield = !!n.sh;
      if (this.off) this.off.parent?.remove(this.off);
      this.off = null;
      if (this.shield) {
        this.off = weaponModel("shield");
        this.off.rotation.set(0, Math.PI / 2, 0);
        if (this.actor?.handL) {
          this.off.scale.multiplyScalar(k);
          this.actor.handL.add(this.off);
        } else {
          this.off.position.set(0.06, 0.05, -0.1);
          (this.skin?.holder("foreL") ?? this.rig.bones.foreL).add(this.off);
        }
        // which shield it is is not sent, only that there is one: everyone's is the round wooden one
        const round = resolveMeshy18Held({ id: "arm_stump_shield", family: "", moveset: "shield" });
        if (round) this.model("off", meshy18Url(`${round.key}.glb`), (body, scale) => {
          // 0.8 m across with its origin at the bottom rim: a 0.56 m shield, centred on the arm
          body.scale.setScalar(0.7 * scale);
          body.rotation.set(0, Math.PI / 2, 0);
          body.position.copy(this.off!.position).y -= 0.28 * scale;
          return body;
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
      this.skin?.dispose();
      this.skin = null;
      this.rig = buildRealisticHuman({ ...this.look, armour: armourFromCode(n.ar), keepArmour: true });
      this.poser = new Poser(this.rig);
      this.rig.group.position.copy(old.position);
      this.rig.group.rotation.y = old.rotation.y;
      this.rig.group.visible = old.visible;
      old.parent?.add(this.rig.group);
      old.parent?.remove(old);
      this.held = this.off = null;
      this.weapon = "";
      this.shield = false;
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
    this.phase = advanceHumanGait(this.phase, speed, !!n.sp, dt);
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
    this.skin?.sync({ ...hp, shield: this.shield }, dt);
  }

  remove() {
    this.gone = true;
    this.skin?.dispose();
    this.skin = null;
    this.actor?.dispose();
    this.rig.group.parent?.remove(this.rig.group);
    this.plate.remove();
  }
}
