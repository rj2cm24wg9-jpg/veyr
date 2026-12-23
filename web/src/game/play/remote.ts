import type * as THREE from "three";
import { clone as cloneSkinnedModel } from "three/examples/jsm/utils/SkeletonUtils.js";
import { Poser, buildRealisticHuman, poseHuman, type HumanAction, type HumanLook, type Rig } from "../engine/rig";
import type { PlayerState } from "./env";
import type { ZoneId } from "../data/zones";
import { weaponModel } from "./weapons";
import { armourFromCode, wearsWool } from "./gear";
import { WOOL_COAT, drawnGear, skipHiddenBody, wearCloth } from "./cloth";
import { type ModelActor, dressAdventurer, poseAdventurer } from "../engine/models";
import { REAL_SKIN_URL, RealSkin } from "../engine/realskin";
import { advanceHumanGait, newGait, stepGait, strideAmp } from "../engine/procedural-locomotion";
import { ITEMS } from "../data/items";
import { backSocket, dressWeapon, heldSide, loadShield } from "./held";
import { stowedWeaponId } from "../systems/hotbar";
import { loadGobkit } from "./gobkit";
import { BlowWatch, strikePeak } from "./peerblow";
import { type Job, type Spot, jobOf, kneels, stationJob, stationYaw, workPeak, workPose } from "./peerwork";
import { kneel, ladle } from "./peertools";
import { lying } from "./crows";
import { PeerFx, readyArrow } from "./peerfx";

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
  /** the kind of station something was made at in the last moments (data/zones.ts Station); older clients do not send it */
  wk?: string;
  /** the weapon on their back, "" for none; clients that do not send it leave it to be told from what they put away */
  bk?: string;
};

/** Seconds a tool stays in the hand after the last stroke, so a run of strokes does not juggle it with the weapon. */
const TOOL_LINGER = 1.3;
/** Seconds between two blows of the hammer, or two breaths of steam, at a station. */
const STATION_BEAT = 0.625;

/** Everyone drawn here, so that one player's work can be told by who lies beside them. */
const everyone = new Set<RemotePlayer>();
const nearest = (d: number, p: { x: number; z: number }, x: number, z: number) => Math.min(d, Math.hypot(p.x - x, p.z - z));

/** What each character was seen to put away, the latest first: kept while the game runs, so a dropped line does not lose it. */
const putAway = new Map<string, string[]>();

/** A code-built weapon: its shape is this one's alone, so it goes with it (drop). */
const standIn = (id: string) => { const g = weaponModel(id); g.userData.own = true; return g; };
/** Takes a held thing away, and a code-built one out of graphics memory; loaded models are shared and stay. */
function drop(o: THREE.Object3D | null | undefined) {
  o?.parent?.remove(o);
  if (o?.userData.own) o.traverse((c) => { const g = (c as THREE.Mesh).geometry; if (g && g.userData.owner !== "shared") g.dispose(); });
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
  private speed = 0;
  private posed: HumanAction = "none";
  private gait = newGait();
  private blows = new BlowWatch();
  private fx: PeerFx | null = null;
  private weapon = "";
  private shield = 0;
  private stowed = "";
  private back: THREE.Object3D | null = null;
  private held: THREE.Object3D | null = null;
  private job: Job | null = null;
  private jobLeft = 0;
  private beat = 0;
  private turn = 0;
  private knee = 0;
  private tools = new Map<string, THREE.Object3D>();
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
    everyone.add(this);
    this.dress();
  }

  /** Where this player is working, and what lies near them. */
  private spot(n: NetPlayer): Spot {
    let carcass = Infinity;
    let fallen = lying.me?.dead ? nearest(Infinity, lying.me, n.x, n.z) : Infinity;
    for (const c of lying.carrion) carcass = nearest(carcass, c, n.x, n.z);
    for (const r of everyone) if (r !== this && r.net?.d && r.net.zn === n.zn) fallen = nearest(fallen, r.net, n.x, n.z);
    return { zone: n.zn, x: n.x, z: n.z, yaw: n.yw, carcass, fallen };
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
      wearCloth(rig, model, this.armour);
      this.skin = new RealSkin(rig, model);
      skipHiddenBody(rig);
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
    drop(this.held);
    drop(this.off);
    drop(this.back);
    this.held = this.off = this.back = null;
    for (const t of this.tools.values()) drop(t);
    this.tools.clear();
    this.weapon = this.stowed = "";
    this.shield = 0;
  }

  /** Frees a code-built body nobody wears any more: each change of armour makes a new one. Its materials are shared. */
  private scrap(group: THREE.Object3D) {
    group.getObjectByName("human-lod")?.traverse((o) => { if ((o as THREE.Mesh).isMesh) (o as THREE.Mesh).geometry.dispose(); });
  }

  /** Puts the job's tool in the hand and the weapon out of sight, or the weapon back when there is no job. */
  private wield(tool: string | null | undefined) {
    if (tool && !this.tools.has(tool)) {
      const k = this.actor ? 1 / this.actor.root.scale.x : 1;
      const stand = tool === "ladle" ? ladle() : standIn(tool);
      stand.scale.multiplyScalar(k);
      this.tools.set(tool, stand);
      (this.actor?.handR ?? this.rig.sockets.gripR).add(stand);
      const w = ITEMS[tool];
      if (w) dressWeapon(stand, w, () => this.tools.get(tool) === stand, (model) => {
        model.scale.setScalar(k);
        model.visible = stand.visible;
        drop(stand);
        this.tools.set(tool, model);
      });
    }
    if (this.held) this.held.visible = tool === undefined;
    for (const [id, t] of this.tools) t.visible = id === tool;
    // the pick or axe they work with is the one they took from their back
    if (this.back) this.back.visible = !tool || ITEMS[tool]?.family !== ITEMS[this.stowed]?.family;
  }

  private gear(n: NetPlayer) {
    const k = this.actor ? 1 / this.actor.root.scale.x : 1;
    if (n.w !== this.weapon) {
      const was = this.weapon;
      if (was) putAway.set(this.charId, [was, ...(putAway.get(this.charId) ?? []).filter((id) => id !== was)].slice(0, 4));
      this.weapon = n.w;
      drop(this.held);
      this.held = null;
      const w = ITEMS[n.w];
      if (w?.family === "bow") readyArrow();
      if (w && n.w !== "wpn_fists") {
        const held = standIn(n.w);
        held.scale.multiplyScalar(k);
        this.held = held;
        const side = heldSide(w);
        ((side === "L" ? this.actor?.handL : this.actor?.handR) ?? this.rig.sockets["grip" + side]).add(held);
        dressWeapon(held, w, () => this.held === held, (model) => {
          model.scale.setScalar(k);
          drop(held);
          this.held = model;
        });
      }
    }
    // the same choice the wearer's own game makes from their hotbar: a weapon before a tool, never what is in the hand
    const stowed = (!this.skin ? null : stowedWeaponId(n.bk === undefined ? putAway.get(this.charId) ?? [] : [n.bk], n.w)) ?? "";
    if (stowed !== this.stowed) {
      this.stowed = stowed;
      drop(this.back);
      this.back = null;
      if (stowed) {
        const back = standIn(stowed);
        back.name = "stowed:" + stowed;
        this.back = back;
        backSocket(this.rig, !["", "leather"].includes(armourFromCode(this.armour).chest ?? "")).add(back);
        dressWeapon(back, ITEMS[stowed], () => this.back === back, (model) => { drop(back); this.back = model; });
      }
    }
    const sh = Number(n.sh) || 0;
    if (sh !== this.shield) {
      this.shield = sh;
      drop(this.off);
      this.off = null;
      if (this.shield) {
        const hang = (o: THREE.Object3D) => {
          o.scale.multiplyScalar(k);
          this.off = o;
          (this.actor?.handL ?? this.skin?.holder("foreL") ?? this.rig.bones.foreL).add(o);
        };
        const off = standIn("shield");
        off.rotation.set(0, Math.PI / 2, 0);
        if (!this.actor?.handL) off.position.set(0.06, 0.05, -0.1);
        hang(off);
        void loadShield({ id: "", family: "shield", moveset: "shield" }).then((model) => {
          if (!model || this.off !== off) return;
          if (this.actor?.handL) model.position.set(0, 0, 0);
          drop(off);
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
    // up again where they fell: someone pulled them up (anyone who wakes does so elsewhere)
    if (this.state.dead && !n.d && !zoneChanged && last && this.rig.group.visible && Math.hypot(last.x - n.x, last.z - n.z) < 3) this.effects().rise(n.x, n.y, n.z);
    if (last && Math.hypot(last.x - n.x, last.z - n.z) > 12) this.buf.length = 0;
    this.buf.push({ t: now, x: n.x, z: n.z, y: n.y, yaw: n.yw });
    if (this.buf.length > 24) this.buf.shift();
    this.blows.hear(n.ac, n.a);
    if (n.ac !== this.ac || n.a !== this.action) {
      const fresh = n.ac !== this.ac;
      this.ac = n.ac;
      this.action = n.a;
      this.at = n.at;
      this.dur = Math.max(0.05, n.du);
      if (n.a === "gather") {
        // a late tick of a stroke already played out is still that stroke: what it was done to may be gone by now
        if (fresh) this.job = jobOf(n.a, n.du, ITEMS[n.w], this.spot(n));
        this.jobLeft = TOOL_LINGER;
      } else if (n.a !== "none") this.job = null; // a fight or a fall: the weapon is back in hand at once
    }
    if ((n.ar ?? "") !== this.armour) {
      // armour is part of the body mesh: rebuild it, then hang the weapon and shield again
      this.armour = n.ar ?? "";
      const old = this.rig.group;
      this.rig = buildRealisticHuman({ ...this.look, ...(wearsWool(n.ar) ? { coat: WOOL_COAT } : {}), armour: armourFromCode(n.ar), keepArmour: true });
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
      this.fx?.show(false);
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
    this.fx?.show(g.visible);
    if (!g.visible) return this.blows.forget();
    g.position.set(s.x, s.y, s.z);
    // the drawn speed, smoothed: network jitter would otherwise read as hard stops and starts
    if (dt > 0) this.speed += (Math.min(9, Math.hypot(s.x - ox, s.z - oz) / dt) - this.speed) * (1 - Math.exp(-dt * 14));
    const speed = this.speed < 0.03 ? 0 : this.speed;
    this.phase = advanceHumanGait(this.phase, speed, !!n.sp, dt);
    stepGait(this.gait, speed, s.yaw, dt);
    if (this.action === "dead") this.at += dt;
    else if (this.action !== "none") {
      this.at = Math.min(1, this.at + dt / this.dur);
      if (this.at >= 1 && this.action !== "charge") this.action = "none";
    }
    const item = ITEMS[n.w];
    const family = item?.family;
    const armed = !!n.w && n.w !== "wpn_fists";
    const gathers = this.action === "gather";
    const station = n.wk && this.action === "none" && speed < 0.4 && !n.b ? n.wk : "";
    if (station) {
      this.job = stationJob(station);
      this.jobLeft = 0.3;
    } else if (gathers) this.jobLeft = TOOL_LINGER;
    else if ((this.jobLeft -= dt) <= 0 || n.b) this.job = null;
    const job = this.job;
    this.wield(job?.tool);
    // a crafter's client need not face the station: here they turn to it, and back when they are done
    const to = station ? stationYaw(station, n.zn, s.x, s.z) : null;
    const off = to === null ? 0 : Math.atan2(Math.sin(to - s.yaw), Math.cos(to - s.yaw));
    this.turn += (off - this.turn) * (1 - Math.exp(-dt * 8));
    g.rotation.y = s.yaw + this.turn;
    const works = !!job && (gathers || !!station);
    this.posed = works ? workPose[job.work] : this.action;
    const bare = works && kneels(job.work); // a knife is worked with like bare hands
    const hp = {
      t: time, move: (speed / 4.2) * (n.sp ? 1.45 : 1), phase: this.phase, action: this.posed, at: this.at,
      block: !!n.b && this.action === "none", armed: bare ? false : armed || works,
      style: family === "bow" || family === "staff" ? family : undefined, plant: strideAmp(speed, !!n.sp),
      strikeAt: works ? workPeak(job.work) : strikePeak(this.action, armed, false), lean: this.gait.lean, bank: this.gait.bank, brake: this.gait.brake,
    } as const;
    if (this.actor) poseAdventurer(this.actor, hp, dt);
    else {
      poseHuman(this.poser, hp, dt);
      this.knee += ((works && kneels(job.work) ? 1 : 0) - this.knee) * (1 - Math.exp(-dt * 16));
      if (this.knee > 0.02) kneel(this.rig, this.knee);
    }
    this.skin?.sync();
    const blow = this.blows.strike(this.at, armed, job ? workPeak(job.work) : 1);
    if (blow === "gather") {
      if (job) this.effects().chips(job.work, s.x, s.y, s.z, s.yaw);
    } else if (blow) this.effects().strike(blow, item, s.x, s.y, s.z, s.yaw);
    if (station && job) {
      this.beat += dt;
      if (this.beat >= STATION_BEAT) {
        this.beat = 0;
        this.effects().chips(job.work, s.x, s.y, s.z, g.rotation.y);
      }
    } else this.beat = 0;
    // stepped as the local player's effects are: on a slow frame a slash must not be over before it was drawn once
    this.fx?.update(Math.min(0.05, dt), this.action, this.at, this.held, item);
  }

  private effects() {
    if (!this.fx) {
      let scene: THREE.Object3D = this.rig.group;
      while (scene.parent) scene = scene.parent;
      this.fx = new PeerFx(scene);
    }
    return this.fx;
  }

  /** What others see on this player (browser checks). */
  drawn() {
    return { ...drawnGear(this.rig, this.held), weapon: this.weapon, back: this.back?.visible ? this.stowed : "", code: this.armour, skin: !!this.skin, blows: { ...(this.fx?.count ?? { slash: 0, arrow: 0, ember: 0, work: 0, rise: 0 }), drawing: this.fx?.drawing() ?? 0, flying: this.fx?.flying() ?? [] }, pose: this.posed, work: this.job?.work ?? "", tool: this.held?.visible ? this.weapon : [...this.tools].find(([, t]) => t.visible)?.[0] ?? "", speed: this.speed };
  }

  remove() {
    this.gone = true;
    everyone.delete(this);
    this.fx?.dispose();
    this.fx = null;
    this.empty();
    this.shed();
    this.actor?.dispose();
    this.actor = null;
    this.scrap(this.rig.group);
    this.rig.group.parent?.remove(this.rig.group);
    this.plate.remove();
  }
}
