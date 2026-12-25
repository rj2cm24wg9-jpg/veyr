import { rng } from "../engine/rng";
import * as THREE from "three";
import { Poser, buildHuman, buildRealisticHuman, poseHuman, type HumanAction, type HumanLook, type Rig } from "../engine/rig";
import { weaponModel } from "./weapons";
import type { ModelActor } from "../engine/models";
import { dressNpc, dressMeshy, type Dressed, type MeshyClips } from "../engine/npcdress";
import { planNpc } from "./npcplan";
import type { ZoneId } from "../data/zones";
import { selectDisposable, type DisposeLater } from "../engine/dispose";
import { npcMoveSpeed, roundYou, skipsAhead } from "./npc-movement";
import { NPC_PACE_REF } from "../engine/gait";
import { hailsOf } from "./village-hails";
import { HAIL_REST } from "./village-life";
import { villageClock } from "./village-dusk";

/**
 * Hearthfen's people. Each walks a loop of stops and does something at each one
 * (hammering, sweeping, tending hives, playing), goes indoors at night, and turns to
 * face you when you speak. Not quest-arrow machines: they are there whether you talk or not.
 */

/** Set by the game before NPCs are built: 0 on the Low tier (head props only), 1 otherwise. */
export const npcQuality: { detail: 0 | 1 } = { detail: 1 };

export type Stop = { x: number; z: number; wait: number; act?: HumanAction; face?: number };

export type NpcDef = {
  id: string;
  name: string;
  role: string;
  look: HumanLook;
  stops: Stop[];
  night?: { x: number; z: number } | "stay";
  hold?: string;
  speed?: number;
  runSpeed?: number;
  /** where they live (Hearthfen's people when omitted) */
  zone?: ZoneId;
  /** what they say when they have no quest business with you (one line, picked at random) */
  lines?: string[];
  /** what they say instead once a world flag is set (e.g. after a boss falls) */
  after?: { flag: string; lines: string[] };
  /** Phase 1 proof family: code-built grounded human, while other NPCs retain the KayKit fallback. */
  realisticBase?: boolean;
  /**
   * Meshy body (MESHY-NPC-02): a rigged Meshy GLB replaces the dressed body on Medium/High,
   * driven by its own clips. Never combined with `hold` (a Meshy rig has no weapon socket) or
   * `realisticBase`; on Low without an opt-in, or if loading fails, the dressed body is worn instead.
   */
  meshyBody?: { url: string } & MeshyClips;
  meshyOnLow?: true;
};

export const NPCS: NpcDef[] = [
  {
    id: "tanic", name: "Tanic", role: "Workshop lane",
    look: { skin: 0xe2c8b0, hair: 0x5a3a22, hairStyle: "tied", shirt: 0xcdbba6, coat: 0x3a3430, coatLong: true, trousers: 0x2e2a26, boots: 0x231d18, height: 1.98, frame: 0.95, pin: true, belt: 0x231d18 },
    // TANIC-01: Meshy skin, rigged in Blender for free; Walking/Idle_11/Talk are retargeted onto it at load
    meshyBody: { url: "/models/shared_npc_tanic_a.glb", walk: "Walking", run: "Running", idle: "Idle_11", talk: "Talk" },
    meshyOnLow: true,
    stops: [{ x: -6.2, z: 9.5, wait: 14, act: "none", face: 1.6 }, { x: -6.6, z: 12.2, wait: 8, act: "talk", face: 1.2 }, { x: -3.2, z: 4.8, wait: 6, act: "none", face: 0.4 }],
    night: "stay",
    speed: 1.1,
  },
  {
    id: "mara", name: "Mara", role: "Smith",
    look: { skin: 0xc8a088, hair: 0x2a2118, hairStyle: "short", shirt: 0x8a7a6a, coat: 0x6a3b2a, trousers: 0x3a3026, boots: 0x2a2018, apron: 0x4a3426, frame: 1.15, height: 1.74, belt: 0x2a1a10 },
    stops: [{ x: 9.4, z: 7.4, wait: 18, act: "hammer", face: Math.PI / 2 }, { x: 8.3, z: 4.2, wait: 4, act: "none", face: 2.4 }, { x: 9.4, z: 7.4, wait: 12, act: "hammer", face: Math.PI / 2 }, { x: 5.0, z: 9.2, wait: 5, act: "none", face: 1.6 }],
    hold: "hammer",
    night: { x: 12.2, z: 16.2 },
  },
  {
    id: "penn", name: "Old Penn", role: "Beekeeper",
    // NPC-RIG-03: the Weary Peasant, rigged for free in Blender; clips are retargeted onto it at load
    meshyBody: { url: "/models/shared_npc_weary_a.glb", walk: "Walking", run: "Running", idle: "Idle_6", talk: "Talk" },
    look: { skin: 0xdcc0a8, hair: 0xddd4c4, hairStyle: "short", shirt: 0xcdbba6, coat: 0xa89a72, trousers: 0x5a5040, boots: 0x3a3026, height: 1.68, frame: 0.95, beard: true, hat: "straw" },
    stops: [{ x: 18.2, z: -11.8, wait: 12, act: "sweep", face: Math.PI / 2 }, { x: 21.5, z: -16.5, wait: 9, act: "sweep", face: 0 }, { x: 12.1, z: -5.0, wait: 8, act: "none", face: -Math.PI / 2 }, { x: 4.4, z: -6.8, wait: 6, act: "talk", face: 1.2 }],
    night: { x: 10.9, z: -7.0 },
    speed: 0.9,
  },
  {
    id: "bramble", name: "Captain Bramble", role: "Village guard",
    look: { skin: 0xd8b8a0, hair: 0x3a2a1c, hairStyle: "short", shirt: 0x5a5a50, coat: 0x2e3428, trousers: 0x2a2a26, boots: 0x1c1916, cape: 0x3c4a34, frame: 1.1, height: 1.84, beard: true },
    stops: [{ x: 2.4, z: 25.5, wait: 7, act: "none", face: 0 }, { x: 2.5, z: -25.5, wait: 6, act: "none", face: Math.PI }, { x: 25, z: -1.5, wait: 6, act: "none", face: Math.PI / 2 }, { x: 8.5, z: 1.2, wait: 3 }],
    night: "stay",
    hold: "spear",
  },
  {
    id: "sera", name: "Sera", role: "Hunter",
    look: { skin: 0xc8a088, hair: 0x3c4a34, hairStyle: "hood", shirt: 0x6a5a48, coat: 0x4a5a3a, trousers: 0x3a3026, boots: 0x2a2018, frame: 0.92, height: 1.72 },
    stops: [{ x: -1.8, z: 27.5, wait: 10, act: "none", face: 0 }, { x: 5.5, z: 36, wait: 7, act: "none", face: 0.3 }, { x: -3.5, z: 33, wait: 6, act: "none", face: -0.4 }],
    night: { x: -8.5, z: 20.5 },
    hold: "spear",
  },
  {
    id: "corrin", name: "Corrin", role: "Trader",
    look: { skin: 0xb88a6a, hair: 0x1c1916, hairStyle: "long", shirt: 0xb59a55, coat: 0x5a4a6a, trousers: 0x3a3026, boots: 0x2a2018, frame: 1.0, height: 1.76 },
    // NPC-RIG-02: the Jovial Craftsman, rigged for free in Blender; clips are retargeted onto it at load
    meshyBody: { url: "/models/shared_npc_jovial_a.glb", walk: "Walking", run: "Running", idle: "Idle_11", talk: "Talk" },
    stops: [{ x: 4.6, z: -4.2, wait: 20, act: "none", face: Math.PI / 2 - 0.2 }, { x: 4.8, z: -6.4, wait: 6, act: "talk", face: 1.2 }],
    night: { x: 10.9, z: -5.6 },
  },
  {
    id: "child1", name: "Wren", role: "Child",
    look: { skin: 0xe2c8b0, hair: 0x8a5a2a, hairStyle: "short", shirt: 0xcdbba6, coat: 0x7a6650, trousers: 0x5a5040, boots: 0x3a3026, height: 1.2, frame: 0.85, headScale: 1.15 },
    stops: [{ x: -2.2, z: 1, wait: 0.5, act: "cheer" }, { x: -6.8, z: -0.8, wait: 0.3 }, { x: -8, z: 5, wait: 0.5, act: "cheer" }, { x: -3.2, z: 6.4, wait: 0.3 }],
    night: { x: -16, z: -1 },
    speed: 2.6,
  },
  {
    id: "child2", name: "Bryn", role: "Child",
    look: { skin: 0xc8a088, hair: 0x2a2118, hairStyle: "tied", shirt: 0xa89a72, coat: 0x5e6b45, trousers: 0x4a4036, boots: 0x3a3026, height: 1.12, frame: 0.8, headScale: 1.15 },
    stops: [{ x: -7, z: 5.6, wait: 0.4 }, { x: -2.6, z: 5.8, wait: 0.6, act: "cheer" }, { x: -2.0, z: 0.4, wait: 0.3 }, { x: -7.6, z: -0.2, wait: 0.6, act: "cheer" }],
    night: { x: -16, z: -1 },
    speed: 2.4,
  },
  {
    id: "v1", name: "Harl", role: "Villager",
    look: { skin: 0xd8b8a0, hair: 0x6a4a2a, hairStyle: "short", shirt: 0xcdbba6, coat: 0x6a5a48, trousers: 0x4a4036, boots: 0x2a2018, frame: 1.05, beard: true },
    meshyBody: { url: "/models/shared_npc_mouser_a.glb", walk: "Walking", run: "Running", idle: "Idle_11", greet: "Wave_One_Hand", talk: "Talk" },
    runSpeed: 3.2,
    stops: [{ x: -2.6, z: -6.2, wait: 6, act: "none", face: 1.2 }, { x: -16.5, z: 4.6, wait: 10, act: "gather", face: -1.6 }, { x: -10, z: 0.5, wait: 3 }],
    night: { x: -16, z: -1 },
  },
  {
    id: "v2", name: "Edda", role: "Villager",
    look: { skin: 0xe2c8b0, hair: 0x9a7a4a, hairStyle: "long", shirt: 0xcdbba6, coat: 0x7a4a3a, trousers: 0x5a4a3a, boots: 0x2a2018, frame: 0.92, height: 1.7 },
    stops: [{ x: 15.5, z: 14.6, wait: 9, act: "gather", face: 0 }, { x: 10.8, z: 17.2, wait: 5, act: "sweep", face: Math.PI }, { x: -1.4, z: -3.2, wait: 5, act: "talk", face: 2 }],
    night: { x: 11.2, z: 16.1 },
  },
  {
    id: "v3", name: "Old Mabry", role: "Villager",
    look: { skin: 0xdcc0a8, hair: 0xcdc4b4, hairStyle: "hood", shirt: 0xa89a72, coat: 0x4a4a5a, trousers: 0x3a3a3a, boots: 0x2a2018, frame: 0.95, height: 1.62 },
    meshyBody: { url: "/models/shared_npc_miner_a.glb", walk: "Walking", run: "Running", idle: "Idle_6", talk: "Talk" },
    stops: [{ x: -5.6, z: 5.8, wait: 22, act: "none", face: 2.9 }, { x: -3.6, z: -3.6, wait: 6, act: "talk", face: 0.6 }],
    night: { x: -16, z: 17 },
    speed: 0.7,
  },
  {
    // The Second Bell: she stands at her own table, west house, with the bell in view (data/second-bell.ts)
    id: "miners_wife", name: "The miner's wife", role: "West house",
    look: { skin: 0xd8b8a0, hair: 0x5a4636, hairStyle: "tied", shirt: 0xbfae94, coat: 0x4c5560, coatLong: true, trousers: 0x3a3434, boots: 0x2a2018, apron: 0xa8987c, height: 1.68, frame: 0.92 },
    stops: [{ x: -15.15, z: 0.11, wait: 4, act: "none", face: 1.72 }], // as WIFE in data/second-bell.ts: the seed reads these as text
    night: { x: -15.6, z: -1.4 },
    speed: 0.9,
    // the Village Maiden, rigged for free in Blender; on Low too, where she is one draw and the dressed body two
    meshyBody: { url: "/models/shared_npc_maiden_a.glb", walk: "Walking", run: "Running", idle: "Idle_6", talk: "Talk" },
    meshyOnLow: true,
  },
];

export const VOSS_NPCS: NpcDef[] = [
  {
    id: "hale", name: "Sergeant Hale", role: "Kingsroad checkpoint",
    look: { skin: 0xd8b8a0, hair: 0x4a4038, hairStyle: "short", shirt: 0x6e7378, coat: 0x2a2622, coatLong: true, trousers: 0x2a2622, boots: 0x1c1916, cape: 0x2f3a4a, frame: 1.15, height: 1.88, beard: true, pin: true },
    stops: [{ x: 196, z: 2, wait: 30, act: "none", face: -Math.PI / 2 }],
    night: "stay",
  },
  {
    id: "guard1", name: "Kingdom guard", role: "Harrenvale road", realisticBase: true,
    look: { skin: 0xc8a088, hair: 0x2a2118, hairStyle: "short", shirt: 0x6e7378, coat: 0x2f3a4a, trousers: 0x2a2622, boots: 0x1c1916, frame: 1.05 },
    stops: [{ x: 197.5, z: -5, wait: 9, act: "none", face: -Math.PI / 2 }, { x: 197.5, z: -12, wait: 9, act: "none", face: -Math.PI / 2 }],
    night: "stay",
    hold: "spear",
  },
  {
    id: "guard2", name: "Kingdom guard", role: "Harrenvale road", realisticBase: true,
    look: { skin: 0xd8b8a0, hair: 0x6a4a2a, hairStyle: "short", shirt: 0x6e7378, coat: 0x2f3a4a, trousers: 0x2a2622, boots: 0x1c1916, frame: 1.0 },
    stops: [{ x: 197.5, z: 7, wait: 12, act: "none", face: -Math.PI / 2 }],
    night: "stay",
    hold: "spear",
  },
];

export class Npc {
  rig: Rig;
  poser: Poser;
  x: number;
  z: number;
  y = 0;
  yaw = 0;
  i = 0;
  wait = 0;
  phase = 0;
  speed = 0;
  talkT = 0;
  faceYaw: number | null = null;
  indoors = false;
  act: HumanAction = "none";
  /** the greeting they are calling to you, or "" (shown by play/npc-plates.ts) */
  hail = "";
  private hailT = 0;
  private hailRest = 0;
  private hails = 0;
  /** VOICE-02: somebody to talk to: walk there, then stand and face them (`to`), with `say` over your head on your turn (voice/speech.ts) */
  chat: { x: number; z: number; to: { x: number; z: number } | null; say: string } | null = null;
  /** done speaking, and listening to you: the hands are still */
  quiet = false;
  private actor: ModelActor | null = null;
  private undress: ((defer?: DisposeLater) => void) | null = null;
  private pose: ((p: { move: number; action: string; at: number; block: boolean; armed: boolean }, dt: number) => void) | null = null;
  private disposed = false;
  private stuck = 0;
  private lastD = 0;

  get zone(): ZoneId {
    return this.def.zone ?? "over";
  }

  /** what they will call out the next time you come by, so its recording can be ready; "" for those who call nothing */
  get nextHail(): string {
    const set = hailsOf(this.def.id, villageClock.hour);
    return set ? set[this.hails % set.length] : "";
  }

  /** Call something out to you now, for this long. */
  call(text: string, seconds: number) {
    this.hail = text;
    this.hailT = seconds;
    this.hailRest = HAIL_REST;
  }

  /** a moment's action laid over the stop's own (The Second Bell: she lifts the bowl) */
  gesture: HumanAction | null = null;

  constructor(public def: NpcDef, parent: THREE.Object3D) {
    this.rig = def.realisticBase ? buildRealisticHuman(def.look) : buildHuman(def.look);
    this.poser = new Poser(this.rig);
    const held = def.hold ? weaponModel(def.hold) : null;
    if (held) this.rig.sockets.gripR.add(held);
    // a modelled body takes over from the code-built one once it has loaded: its own body, head, stock pieces,
    // proportions and props (engine/npcdress.ts), planned from the same look (play/npcplan.ts)
    // the realistic-base guards (PR #103 proportioned adults) keep their code-built body and are never swapped
    const plan = planNpc(def);
    if (!def.realisticBase) {
      const wear = ({ actor: a, pose, dispose: undress }: Dressed) => {
        if (this.disposed) {
          a.dispose();
          undress();
          return;
        }
        for (const c of this.rig.group.children) c.visible = false;
        if (held && a.handR) {
          // the hand sits inside a body scaled by the root's scale; the weapon keeps its own proportions
          const k = a.root.scale;
          held.scale.multiply(new THREE.Vector3(1 / k.x, 1 / k.y, 1 / k.z));
          a.handR.add(held);
          a.ownGeometry(held);
        }
        this.rig.group.add(a.root);
        this.actor = a;
        this.undress = undress;
        this.pose = pose;
      };
      const mb = def.meshyBody;
      if (mb && !def.hold && (npcQuality.detail > 0 || def.meshyOnLow)) {
        // a Meshy body on its own rig; any failure falls back to the dressed body, never to nothing
        dressMeshy(mb.url, plan.height, mb).then(wear, () => { dressNpc(plan, def.look, npcQuality.detail).then(wear, () => {}); });
      } else {
        dressNpc(plan, def.look, npcQuality.detail).then(wear, () => {});
      }
    }
    const s = def.stops[0];
    this.x = s.x;
    this.z = s.z;
    this.yaw = s.face ?? 0;
    this.wait = rng() * s.wait;
    parent.add(this.rig.group);
  }

  dispose(defer?: DisposeLater) {
    if (this.disposed) return;
    this.disposed = true;
    this.rig.group.parent?.remove(this.rig.group);
    const actor = this.actor;
    actor?.dispose(defer);
    this.undress?.(defer);
    this.undress = null;
    this.pose = null;
    this.actor = null;
    const actorObjects = new Set<THREE.Object3D>();
    actor?.root.traverse((o) => actorObjects.add(o));
    const geometries = new Set<THREE.BufferGeometry>();
    this.rig.group.traverse((o) => {
      if (actorObjects.has(o)) return;
      const mesh = o as THREE.Mesh;
      if (mesh.isMesh) geometries.add(mesh.geometry);
    });
    const dispose = (resource: { dispose: () => void }) => defer ? defer(resource) : resource.dispose();
    for (const resource of selectDisposable(geometries, new Set())) dispose(resource);
    dispose(this.rig.mesh.skeleton);
  }

  update(dt: number, t: number, night: boolean, groundAt: (x: number, z: number) => number, resolve: (x: number, z: number) => { x: number; z: number }, player: { x: number; z: number }, visible: boolean) {
    const def = this.def;
    let tx: number;
    let tz: number;
    let act: HumanAction = "none";
    let faceAt: number | undefined;
    const goHome = night && def.night && def.night !== "stay";
    const chat = goHome ? null : this.chat;
    if (goHome) {
      const home = def.night as { x: number; z: number };
      tx = home.x;
      tz = home.z;
    } else if (chat) {
      tx = chat.x;
      tz = chat.z;
    } else {
      const s = def.stops[this.i];
      tx = s.x;
      tz = s.z;
      act = s.act ?? "none";
      faceAt = s.face;
    }
    const d = Math.hypot(tx - this.x, tz - this.z);
    const dp = Math.hypot(player.x - this.x, player.z - this.z);
    let move = 0, go = { x: (tx - this.x) / d, z: (tz - this.z) / d };
    // a greeting as you come by: once, then not again for a while. Not from the other side of the village at night.
    this.hailT -= dt;
    this.hailRest -= dt;
    if (visible && !night && !this.indoors && !chat && this.talkT <= 0 && dp < 5.5 && this.hailRest <= 0) {
      const line = this.nextHail;
      if (line) {
        this.hails++;
        this.call(line, Math.max(3.6, 1.2 + line.length * 0.055));
      } else this.hailRest = HAIL_REST; // somebody who never calls out: no need to ask every frame
    }
    if (this.hail && (this.hailT <= 0 || this.talkT > 0)) this.hail = "";
    // children call out on the run; everyone else stops and turns to you
    const greeting = !!this.hail && this.hailT > 1.4 && (def.speed ?? 1) < 2;
    if (this.talkT > 0) {
      this.talkT -= dt;
      this.faceYaw = Math.atan2(player.x - this.x, player.z - this.z);
      act = this.quiet ? "none" : "talk";
    } else if (chat?.to) {
      this.faceYaw = Math.atan2(chat.to.x - this.x, chat.to.z - this.z);
      act = chat.say ? "talk" : "none";
    } else if (greeting) {
      this.faceYaw = Math.atan2(player.x - this.x, player.z - this.z);
      act = "talk";
    } else if (d > 0.35) {
      // on their rounds they stop when you come right up to them; whoever is expected somewhere goes round you
      if (chat) go = roundYou(go.x, go.z, this.x - player.x, this.z - player.z);
      if (chat || dp > 1.3) move = npcMoveSpeed(def, d, !!goHome);
      act = "none";
      this.faceYaw = Math.atan2(go.x, go.z);
    } else if (!chat) {
      if (goHome) this.indoors = true;
      this.faceYaw = faceAt ?? this.yaw;
      this.wait -= dt;
      if (this.wait <= 0 && !goHome) {
        this.i = (this.i + 1) % def.stops.length;
        this.wait = def.stops[this.i].wait * (0.7 + rng() * 0.6);
      }
      // whoever is idle looks round at you; whoever is working downs tools when you come right up to them
      if (dp < 3.2 && act === "none") this.faceYaw = Math.atan2(player.x - this.x, player.z - this.z);
      else if (dp < 2.6 && act !== "none") {
        this.faceYaw = Math.atan2(player.x - this.x, player.z - this.z);
        act = "none";
      }
    }
    if (!goHome) this.indoors = false;
    if (this.gesture && move === 0 && this.talkT <= 0) act = this.gesture;
    this.act = act;
    if (move > 0) {
      if (d > this.lastD - 0.2 * dt) this.stuck += dt;
      else this.stuck = Math.max(0, this.stuck - dt);
      this.lastD = d;
      if (this.stuck > 2.5) {
        this.stuck = 0;
        if (skipsAhead(d, dp)) {
          this.x = tx;
          this.z = tz;
        } else if (goHome) this.indoors = true;
        else if (!chat) this.i = (this.i + 1) % def.stops.length;
      }
      const s = resolve(this.x + go.x * move * dt, this.z + go.z * move * dt);
      this.x = s.x;
      this.z = s.z;
    }
    this.speed += (move - this.speed) * Math.min(1, dt * 6);
    if (this.faceYaw != null) {
      const diff = Math.atan2(Math.sin(this.faceYaw - this.yaw), Math.cos(this.faceYaw - this.yaw));
      this.yaw += Math.sign(diff) * Math.min(Math.abs(diff), dt * 5);
    }
    this.phase += (this.speed / 1.15) * dt * Math.PI;
    const show = visible && !this.indoors;
    this.rig.group.visible = show;
    if (!show) return;
    this.y = groundAt(this.x, this.z);
    this.rig.group.position.set(this.x, this.y, this.z);
    this.rig.group.rotation.y = this.yaw;
    const hp = { t: t + this.x, move: this.speed / NPC_PACE_REF, phase: this.phase, action: act, at: 0, block: false, armed: !!def.hold && act === "none" };
    if (this.actor && this.pose) this.pose(act === "hammer" || act === "gather" ? { ...hp, at: (t * 0.4) % 1 } : hp, dt);
    else poseHuman(this.poser, hp, dt);
  }
}
