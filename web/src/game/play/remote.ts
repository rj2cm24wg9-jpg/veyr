import * as THREE from "three";
import { Poser, buildRealisticHuman, poseHuman, type HumanAction, type HumanLook, type Rig } from "../engine/rig";
import type { PlayerState } from "./env";
import { ZONES, type ZoneId } from "../data/zones";
import { ITEMS } from "../data/items";
import { NODE_DEFS, nodeTool } from "../data/world";
import { CREEK, IRON } from "../world/layout";
import { weaponModel } from "./weapons";
import { armourFromCode } from "./gear";
import { type ModelActor, dressAdventurer, loadMeshyPlayer, loadModel, makeMeshyPlayer, poseAdventurer, poseMeshyPlayer } from "../engine/models";
import { resolveWeapons01Held, weapons01Url } from "../engine/weapons01";
import { meshy18Url } from "../engine/meshy18";
import { glowTex } from "../engine/textures";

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

// ---- the tool at work. Every job is sent as "gather"; its length and what stands in front of the worker say which it is.

/** Seconds a stroke at a tree takes, by the best axe carried (rules.ts chopSeconds), and the axe that is. */
const CHOPS: readonly (readonly [number, string])[] = [[1.2, "wpn_stone_hatchet"], [0.9, "wpn_iron_axe"], [0.68, "wpn_graveiron_axe"]];
/** Seconds the tool stays in the hand after a stroke, so a run of strokes does not juggle it with the weapon. */
const LINGER = 1.3;
const PICKS = Object.values(ITEMS).filter((i) => i.moveset.includes("pick")).sort((a, b) => a.tier - b.tier);
const byCreek = (x: number, off: number): readonly [number, number] => {
  const [cx, cz] = CREEK.reduce((best, c) => (Math.abs(c[0] - x) < Math.abs(best[0] - x) ? c : best));
  return [cx, cz + off];
};
/** Hearthfen's copper and iron stand where world/overworld.ts puts them, not in the data. */
const FEN: Record<string, readonly (readonly [number, number])[]> = {
  copper: [byCreek(0, 2.3), byCreek(-31, 2.8), byCreek(22, -2.9), byCreek(46, 3)],
  iron: [[IRON.x, IRON.z], [IRON.x - 3, IRON.z + 30]],
};
/** Every rock that wants a pick. */
const ROCKS = NODE_DEFS.filter((d) => d.tier >= 2 && nodeTool(d) === "pick").flatMap((d) => {
  const at = d.x !== undefined && d.z !== undefined ? [d.x, d.z] : d.zone === "over" ? FEN[d.kind]?.[Number(d.id.split("_")[1])] : undefined;
  return at ? [{ zone: d.zone, tier: d.tier, x: ZONES[d.zone].ox + at[0], z: at[1] }] : [];
});

/** The tool swung in the gather `n` has just begun, or "" when it is work for the hands. */
function toolOf(n: NetPlayer): string {
  const held = ITEMS[n.w];
  const chop = CHOPS.find(([s]) => Math.abs(n.du - s) < 0.006);
  if (chop) return held?.family === "axe" ? n.w : chop[1];
  if (n.du > 0.71) return "";
  if (held?.moveset.includes("pick")) return n.w;
  const rock = ROCKS.find((r) => {
    const off = Math.atan2(r.x - n.x, r.z - n.z) - n.yw;
    return r.zone === n.zn && Math.hypot(r.x - n.x, r.z - n.z) < 3.2 && Math.cos(off) > 0.95;
  });
  return rock ? (PICKS.find((p) => p.tier >= rock.tier) ?? PICKS[PICKS.length - 1]).id : "";
}

/** Where the hero's fists close, from the hand bones, in metres: where the local player's own grips lie (engine/realskin.ts). */
const GRIP = {
  R: { at: [0.0168, 0.0121, 0.0572], turn: [-0.1006, 0, -0.6014, 0.7926] },
  L: { at: [-0.0143, 0.008, 0.0586], turn: [-0.0614, 0, 0.6214, 0.7811] },
};
const _v = new THREE.Vector3();
/** A place for things on a bone, in the body's own metres whatever units the skeleton is in. The loader drops the colon from bone names. */
function socket(rig: Rig, a: ModelActor, bone: string, at: number[], turn: number[]) {
  const b = a.root.getObjectByName("mixamorig" + bone);
  if (!b) return undefined;
  rig.group.updateWorldMatrix(true, true);
  const k = rig.group.getWorldScale(_v).x / b.getWorldScale(_v).x;
  const g = new THREE.Group();
  g.position.fromArray(at).multiplyScalar(k);
  g.quaternion.fromArray(turn).normalize();
  g.scale.setScalar(k);
  b.add(g);
  return g;
}

/** Takes a code-built weapon away and out of graphics memory; its shape is its own. */
function drop(o: THREE.Object3D | null) {
  o?.parent?.remove(o);
  if (o?.userData.own) o.traverse((c) => { const g = (c as THREE.Mesh).geometry; if (g && g.userData.owner !== "shared") g.dispose(); });
}

// ---- the lantern. Game.ts keeps a lantern's worth of light about the local player wherever it is dark. Others carry theirs where it
// can be seen: at the belt, with its glow and the pool it throws. Everyone drawn stands in the same zone, so they share one brightness.

/** The left of the belt, on the standing body. */
const BELT = [0.25, 0.7, 0.02] as const;
const LANTERN = "shared_prop_lantern_rustic.glb";
const flame = new THREE.SpriteMaterial({ color: 0xffb060, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending });
// drawn among the solid things, after the ground and before the players (overLight), so it lies on the one and not over the other
const pool = new THREE.MeshBasicMaterial({ color: 0xff9a48, depthWrite: false, blending: THREE.AdditiveBlending });
// the pool is flat and the ground is not: its depth is taken a stride nearer the eye, so that small rises do not cut it off in a
// straight line, while whatever stands well in front still hides it
pool.onBeforeCompile = (sh) => {
  sh.vertexShader = sh.vertexShader.replace("#include <project_vertex>", `#include <project_vertex>
  vec4 near = projectionMatrix * vec4(mvPosition.xyz * max(0.2, 1.0 - 1.3 / length(mvPosition.xyz)), 1.0);
  gl_Position.z = near.z / near.w * gl_Position.w;`);
};
const poolGeo = new THREE.PlaneGeometry(5, 5).rotateX(-Math.PI / 2);
poolGeo.userData.owner = "shared";
const overLight = (o: THREE.Object3D) => o.traverse((m) => { if ((m as THREE.Mesh).isMesh) m.renderOrder = 2; });
let own: THREE.PointLight | null = null;
let dark = 0;
/** How dark it is about here, 0 to 1: the strength of the local player's own lantern. */
function darkness(o: THREE.Object3D, zone: ZoneId) {
  if (ZONES[zone].indoor) return (dark = 1);
  if (!own?.parent) {
    let top = o;
    while (top.parent) top = top.parent;
    own = (top.children.find((c) => (c as THREE.PointLight).isPointLight && (c as THREE.PointLight).decay === 1.3) as THREE.PointLight) ?? null;
  }
  // at full night it burns at 3.15; above 6 it is lending itself to a boss's entrance, and says nothing of the hour
  if (own && own.intensity < 6) dark = Math.min(1, own.intensity / 3.15);
  return dark;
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
  private shield = false;
  private held: THREE.Object3D | null = null;
  private off: THREE.Object3D | null = null;
  private armour = "";
  private actor: ModelActor | null = null;
  private gripL: THREE.Object3D | undefined;
  private tool = "";
  private toolLeft = 0;
  private belt: THREE.Object3D | null = null;
  private lantern: THREE.Group | null = null;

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
    this.gripL = undefined;
    this.belt = null;
    this.lantern?.parent?.remove(this.lantern);
    this.lantern = null;
    const kaykit = () => {
      dressAdventurer(this.body, this.look, armourFromCode(this.armour || undefined)).then((a) => {
        if (this.rig !== rig) { a.dispose(); return; }
        for (const c of rig.group.children) c.visible = false;
        rig.group.add(a.root);
        this.actor = a;
        drop(this.held);
        this.off?.parent?.remove(this.off);
        this.held = this.off = null;
        this.weapon = "";
        this.shield = false;
        if (this.net) this.gear(this.net);
      }, () => {});
    };
    loadMeshyPlayer().then((tpl) => {
      if (this.rig !== rig) return;
      const a = makeMeshyPlayer(tpl);
      for (const c of rig.group.children) c.visible = false;
      rig.group.add(a.root);
      a.handR = socket(rig, a, "RightHand", GRIP.R.at, GRIP.R.turn) ?? a.handR;
      overLight(a.root);
      this.gripL = socket(rig, a, "LeftHand", GRIP.L.at, GRIP.L.turn);
      this.actor = a;
      // measured while the hero still stands in its bind pose, so what hangs there hangs upright
      const hips = a.root.getObjectByName("mixamorigHips");
      if (hips) {
        this.belt = new THREE.Group();
        new THREE.Matrix4().makeTranslation(...BELT).premultiply(rig.group.matrixWorld).premultiply(hips.matrixWorld.clone().invert())
          .decompose(this.belt.position, this.belt.quaternion, this.belt.scale);
        hips.add(this.belt);
      }
      drop(this.held);
      this.off?.parent?.remove(this.off);
      this.held = this.off = null;
      this.weapon = "";
      this.shield = false;
      if (this.net) this.gear(this.net);
    }, kaykit);
  }

  private gear(n: NetPlayer) {
    const k = this.actor ? 1 / this.actor.root.scale.x : 1;
    const id = this.tool || n.w;
    if (id !== this.weapon) {
      this.weapon = id;
      drop(this.held);
      this.held = null;
      if (id && id !== "wpn_fists") {
        const made = ITEMS[id] ? resolveWeapons01Held(ITEMS[id]) : null;
        const hand = (made?.hand === "L" ? this.gripL : undefined) ?? this.actor?.handR ?? this.rig.sockets.gripR;
        const stand = weaponModel(id);
        stand.userData.own = true;
        if (!this.actor?.meshy) stand.scale.multiplyScalar(k);
        this.held = stand;
        overLight(stand);
        hand.add(stand);
        // the code-built shape stands in until the modelled one has loaded
        if (made) void loadModel(weapons01Url(made.file)).then((tpl) => {
          if (this.held !== stand) return;
          const body = tpl.scene.clone(true);
          body.rotation.set(...made.fit.rot);
          body.scale.setScalar(made.fit.scale);
          body.position.set(...made.fit.at);
          body.traverse((o) => { if ((o as THREE.Mesh).isMesh) o.castShadow = o.receiveShadow = true; });
          const model = new THREE.Group().add(body);
          model.name = "held:" + made.key;
          model.scale.copy(stand.scale);
          overLight(model);
          drop(stand);
          this.held = model;
          hand.add(model);
        }, () => {});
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
          this.rig.bones.foreL.add(this.off);
        }
      }
    }
  }

  /** Lights this player's lantern where it is dark, and puts it out in daylight. */
  private carryLight(time: number, zone: ZoneId) {
    const d = darkness(this.rig.group, zone);
    if (d > 0.08 && !this.lantern && this.actor) this.hangLantern();
    if (!this.lantern) return;
    this.lantern.visible = this.pool.visible = d > 0.08;
    const k = d * (0.9 + Math.sin(time * 11) * 0.05 + Math.sin(time * 23) * 0.04);
    flame.opacity = 0.85 * k;
    pool.opacity = 0.3 * k;
  }

  private pool = new THREE.Mesh(poolGeo, pool);

  private hangLantern() {
    const rig = this.rig;
    const g = (this.lantern = new THREE.Group());
    g.name = "peer-lantern";
    if (this.belt) this.belt.add(g);
    else {
      g.position.set(...BELT);
      rig.group.add(g);
    }
    flame.map = pool.map = glowTex();
    const glow = new THREE.Sprite(flame);
    glow.position.y = 0.12;
    glow.scale.setScalar(0.75);
    this.pool.name = "peer-lantern-pool";
    this.pool.position.y = 0.05;
    this.pool.renderOrder = 1;
    g.add(glow);
    rig.group.add(this.pool);
    void loadModel(meshy18Url(LANTERN)).then((tpl) => {
      const body = tpl.scene.clone(true);
      body.scale.setScalar(0.27);
      overLight(body);
      g.add(body);
    }, () => {});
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
      const tool = n.a === "gather" ? toolOf(n) : "";
      if (tool) this.toolLeft = this.dur + LINGER;
      // the hands' own work, or a blow, puts the tool by at once
      if (tool || n.a !== "none") this.tool = tool;
    }
    if ((n.ar ?? "") !== this.armour) {
      // armour is part of the body mesh: rebuild it, then hang the weapon and shield again
      this.armour = n.ar ?? "";
      const old = this.rig.group;
      this.rig = buildRealisticHuman({ ...this.look, armour: armourFromCode(n.ar) });
      this.poser = new Poser(this.rig);
      this.rig.group.position.copy(old.position);
      this.rig.group.rotation.y = old.rotation.y;
      this.rig.group.visible = old.visible;
      old.parent?.add(this.rig.group);
      old.parent?.remove(old);
      drop(this.held);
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
    this.phase += (speed / (n.sp ? 1.6 : 1.15)) * dt * Math.PI;
    if (this.action === "dead") this.at += dt;
    else if (this.action !== "none") {
      this.at = Math.min(1, this.at + dt / this.dur);
      if (this.at >= 1 && this.action !== "charge") this.action = "none";
    }
    if (this.tool && (this.toolLeft -= dt) <= 0) {
      this.tool = "";
      this.gear(n);
    }
    this.carryLight(time, localZone);
    const hp = {
      t: time, move: (speed / 4.2) * (n.sp ? 1.45 : 1), phase: this.phase, action: this.tool && this.action === "gather" ? "heavy" as const : this.action, at: this.at,
      block: !!n.b && this.action === "none", armed: !!n.w && n.w !== "wpn_fists",
    };
    if (this.actor) (this.actor.meshy ? poseMeshyPlayer : poseAdventurer)(this.actor, hp, dt);
    else poseHuman(this.poser, hp, dt);
  }

  remove() {
    drop(this.held);
    this.rig.group.parent?.remove(this.rig.group);
    this.plate.remove();
  }
}
