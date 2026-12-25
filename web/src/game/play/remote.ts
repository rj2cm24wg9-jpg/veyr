import * as THREE from "three";
import { bearing, cueSays, doing, gotUp, tagSays, plateY, type Box, crafted, CRAFT_SHOWS } from "./doing";
import { Poser, buildRealisticHuman, poseHuman, type HumanAction, type HumanLook, type Rig } from "../engine/rig";
import type { PlayerState } from "./env";
import type { ZoneId } from "../data/zones";
import { secondHold, shieldSent, styleOf, weaponModel } from "./weapons";
import { REAL_SKIN_URL, RealSkin, realSkinOn } from "../engine/realskin";
import type { Dressed } from "../engine/people";
import type { Look } from "../look";
import { clone as cloneSkinnedModel } from "three/examples/jsm/utils/SkeletonUtils.js";
import { loadGobkit } from "./gobkit";
import { armourFromCode } from "./gear";
import { ITEMS } from "../data/items";
import { type ModelActor, dressAdventurer, loadMeshyPlayer, loadModel, makeMeshyPlayer, poseAdventurer, poseMeshyPlayer } from "../engine/models";
import { resolveWeapons01Held, weapons01Url } from "../engine/weapons01";
import { lowTier } from "../engine/lowTier";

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
  /** the suits worn, with a letter for every set that is drawn (play/wardrobe.ts suitCode); a client without it is read by `ar` */
  as?: string;
  /** pieces that matter to a boss (bosses/shift-kit.ts) */
  kt?: string;
  /** things crafted so far; a rise is them crafting */
  cr?: number;
  /** has a trader's counter or barter offer open */
  tr?: number;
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
/** seconds "Up again" and the ring's swell last after someone has been helped up, and the colour of it */
const UP_FOR = 3;
const RING_UP = 0xffe6b0;
/** the objective banner in the overlay's own pixels, or null while there is none on show; measured a few times a second */
let banner: Box | null = null;
let bannerAt = -Infinity;
function bannerBox(overlay: Element, now: number) {
  if (now - bannerAt < 250) return banner;
  bannerAt = now;
  const el = document.querySelector(".vm-objective");
  if (!el || !el.checkVisibility({ visibilityProperty: true })) return (banner = null);
  const q = el.getBoundingClientRect();
  const o = overlay.getBoundingClientRect();
  return (banner = { l: q.left - o.left, r: q.right - o.left, t: q.top - o.top, b: q.bottom - o.top });
}
/** the sizes of townspeople's name labels, read once for each */
const labelSizes = new WeakMap<HTMLElement, { w: number; h: number }>();
/** Townspeople's name labels on show (play/npc-plates.ts), from where they have been put: no layout is read. */
function labelBoxes(overlay: Element) {
  const boxes: Box[] = [];
  for (const el of overlay.getElementsByClassName("vm-npc") as HTMLCollectionOf<HTMLElement>) {
    const at = /translate3d\((-?[\d.]+)px, (-?[\d.]+)px/.exec(el.style.transform);
    if (!at || Number(el.style.opacity) < 0.3) continue;
    let z = labelSizes.get(el);
    if (!z?.w) labelSizes.set(el, (z = { w: el.offsetWidth, h: el.offsetHeight }));
    const x = Number(at[1]), y = Number(at[2]);
    boxes.push({ l: x - z.w / 2, r: x + z.w / 2, t: y - z.h, b: y });
  }
  return boxes;
}
/** the HUD a moved nameplate keeps out from behind, measured a few times a second */
const HUD_PARTS = ".vm-vitals, .vm-party, .vm-cluster .vm-btn, .vm-eye, .vm-tip, .vm-home-toggle, .vm-home-entry, .vm-boss, .vm-compass, .vm-tracker";
let hud: Box[] = [],
  hudAt = -1;
function hudBoxes(now: number) {
  if (Math.abs(now - hudAt) > 0.25) {
    hudAt = now;
    hud = [...document.querySelectorAll(HUD_PARTS)].map((e) => e.getBoundingClientRect()).filter((q) => q.width > 0).map((q) => ({ l: q.left, r: q.right, t: q.top, b: q.bottom }));
  }
  return hud;
}
/** the actions that are a blow being struck */
const FIGHT = /^(light|heavy|charge|cast)/;
/** a small drawing for each thing the tag can say, in the colours of the item icons: wood haft, pale steel, moss, copper */
const HAFT = "#a07850";
const STEEL = "#d6cfc0";
const TAG_ICONS: Record<string, string> = {
  Chopping: `<path d="M11 41 30 14" stroke="${HAFT}"/><path d="M24 11C33 5 43 12 40 23C36 19 32 19 27 21Z" fill="${STEEL}" stroke="${STEEL}" stroke-width="3"/>`,
  Mining: `<path d="M13 41 29 17" stroke="${HAFT}"/><path d="M11 12C23 5 36 9 43 23C33 16 22 13 11 12Z" fill="${STEEL}" stroke="${STEEL}" stroke-width="3"/>`,
  Gathering: `<path d="M12 36C10 18 22 8 40 8C40 26 30 38 12 36Z" fill="#8a9450" stroke="#8a9450" stroke-width="3"/><path d="M7 42 30 18" stroke="#d9d3a8" stroke-width="3"/>`,
  Tending: `<path d="M24 40C10 30 6 24 6 17C6 8 19 7 24 16C29 7 42 8 42 17C42 24 38 30 24 40Z" fill="#c4764f" stroke="#c4764f" stroke-width="3"/>`,
  Crafting: `<path d="M9 17H33C33 23 28 25 25 26V32H31V38H13V32H19V26C13 25 9 22 9 17Z" fill="${STEEL}" stroke="${STEEL}" stroke-width="3"/><path d="M30 8 40 13" stroke="${HAFT}"/>`,
  Trading: `<circle cx="19" cy="29" r="11" fill="#d8b25a" stroke="#d8b25a" stroke-width="2"/><circle cx="31" cy="19" r="11" fill="#b8873f" stroke="#3a2c1c" stroke-width="3"/>`,
  Fighting: `<path d="M9 9 34 34M39 9 14 34" stroke="${STEEL}"/><path d="M27 41 41 27M7 27 21 41" stroke="#c4764f"/>`,
  "Needs help": `<path d="M19 6h10v13h13v10H29v13H19V29H6V19h13Z" fill="#d9533a" stroke="#d9533a" stroke-width="2"/>`,
  "Up again": `<path d="M10 26 24 12 38 26M10 39 24 25 38 39" stroke="#ffe6b0"/>`,
};
/** the camera, as last seen drawing a ring: it is what "off screen" and "which way" are measured from */
let eyeCam: THREE.Camera | null = null;
/** a partner nearer than this needs no marker */
const CUE_NEAR = 4;
/**
 * Where it sits: on a ring round a point a little above the middle, as shares of the screen, kept well in from the edges so
 * that on a phone it is clear of the status panel to the left, the buttons either side and the messages below.
 */
const CUE_X = 0.16;
const CUE_Y = 0.23;
const CUE_MID = 0.43;
const _fwd = new THREE.Vector3();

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
  mesh.frustumCulled = false; // so the hook below hands over the camera even when this player is behind you
  mesh.onBeforeRender = (_r, _s, camera) => {
    const d = _eye.setFromMatrixPosition(camera.matrixWorld).distanceTo(_at.setFromMatrixPosition(mesh.matrixWorld));
    eyeCam = camera;
    const down = !!mesh.userData.down;
    const grow = THREE.MathUtils.smoothstep(d, RING_GROW_FROM, RING_GROW_TO);
    m.opacity = THREE.MathUtils.lerp(down ? 0.9 : 0.7, 0.95, grow) * (1 - THREE.MathUtils.smoothstep(d, down ? RING_FADE_DOWN : RING_FADE, down ? RING_FAR_DOWN : RING_FAR));
    // this frame's matrix is read after this hook, so the new size shows at once
    // and it swells, easing back, when they have just been helped up
    const size = (1 + RING_GROW * grow) * (1 + 0.45 * (mesh.userData.pulse ?? 0));
    mesh.scale.set(size, 1, size);
    mesh.updateMatrixWorld();
  };
  return mesh;
}

/** Metres: a name is plain to read up to the first and gone by the second. */
const NAME_NEAR = 9;
const NAME_FAR = 16;
/** They wave to someone who comes this close, and again only after a real parting: this far off, or this many seconds on. */
const GREET = 7;
const PARTED = 20;
const GREET_AGAIN = 45;
/** seconds a wave lasts, and how long the hands must have been idle before it */
const WAVE = 2.6;
const IDLE = 1.2;

const _d = new THREE.Vector3();
const _t = new THREE.Vector3();
const _q = new THREE.Quaternion();
const _p = new THREE.Quaternion();
const _s = new THREE.Vector3();

/** Turns `bone` until `tip`, further down the limb, lies the way of (x, y, z) in the frame of `body`; `k` is how much of the way. */
function aim(bone: THREE.Object3D, tip: THREE.Object3D, body: THREE.Object3D, x: number, y: number, z: number, k: number) {
  tip.updateWorldMatrix(true, false);
  _d.setFromMatrixPosition(tip.matrixWorld).sub(_t.setFromMatrixPosition(bone.matrixWorld)).normalize();
  _t.set(x, y, z).transformDirection(body.matrixWorld);
  _q.setFromUnitVectors(_d, _t);
  bone.parent!.matrixWorld.decompose(_s, _p, _s);
  // the turn is found in the world; the bone wants it in its parent's frame
  _q.multiply(_p).premultiply(_p.invert()).multiply(bone.quaternion);
  bone.quaternion.slerp(_q, k);
}

/**
 * Where this client's own player stands. Game keeps one hand-lantern light on them wherever they are, lit or not,
 * and it is the only one of its falloff in the scene; so nothing new has to be handed in here.
 */
let own: THREE.Object3D | null = null;
function viewer(from: THREE.Object3D) {
  if (own?.parent) return own.position;
  let top = from;
  while (top.parent) top = top.parent;
  own = top.children.find((c) => (c as THREE.PointLight).isPointLight && (c as THREE.PointLight).decay === 1.3) ?? null;
  return own?.position ?? null;
}

/**
 * Kneeling to someone, or to a fallen animal: the right knee on the ground, the back bent over, both hands reaching down.
 * Each line is a bone, the point further along it, and the way it should lie from the body; parents come first.
 */
const KNEEL: [string, string, number, number, number][] = [
  ["spine", "head", 0, 0.82, 0.57],
  ["thighL", "shinL", 0.16, -0.12, 1], ["shinL", "footL", 0, -1, 0.05],
  ["thighR", "shinR", -0.1, -1, 0.22], ["shinR", "footR", -0.05, -0.08, -1],
  ["armL", "foreL", 0.14, -0.62, 0.77], ["foreL", "handL", -0.16, -0.7, 0.7],
  ["armR", "foreR", -0.14, -0.62, 0.77], ["foreR", "handR", 0.16, -0.7, 0.7],
];
/** how far the hips come down, metres */
const KNEEL_DROP = 0.42;
/** the hero's names for the same bones; "head" is the top of the back */
const HERO: Record<string, string> = {
  spine: "Spine", head: "Neck", thighL: "LeftUpLeg", shinL: "LeftLeg", footL: "LeftFoot", thighR: "RightUpLeg", shinR: "RightLeg", footR: "RightFoot",
  armL: "LeftArm", foreL: "LeftForeArm", handL: "LeftHand", armR: "RightArm", foreR: "RightForeArm", handR: "RightHand",
};

/**
 * Which jobs are done on the knees, told by how long they last, which is all that is sent: a helping hand to a downed friend
 * or the dressing of a kill (1.1 s), and the longer held revive. Mining and chopping never take these times.
 */
export const kneels = (action: HumanAction, dur: number) => action === "gather" && (Math.abs(dur - 1.1) < 0.005 || dur >= 2.5);

type Arm = { upper: THREE.Object3D; fore: THREE.Object3D; hand: THREE.Object3D; rest: THREE.Quaternion[]; side: number };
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
  private crafts: number | null = null;
  private phase = 0;
  private weapon = "";
  private shield = 0;
  /** the person they chose, dressed; should that not load, the hero worn over the armoured body (a plain hero model would hide the armour) */
  private skin: RealSkin | Dressed | null = null;
  private gone = false;
  /** draw people by their light version (Game.ts hands over the tier) */
  static light = () => true;
  private held: THREE.Object3D | null = null;
  private off: THREE.Object3D | null = null;
  private armour = "-----";
  private lightly = RemotePlayer.light();
  /** what they hold is the simple, code-built one: on Low */
  private plain = false;
  private actor: ModelActor | null = null;
  /** the ring on the ground; it hangs beside the body, which is rebuilt and hidden under it as armour and models change */
  private ring = ring();
  /** the tag above the nameplate naming the job they are at, and the seconds it has left */
  private tag = document.createElement("em");
  private shownTag = 0;
  /** the plate's size with its tag, re-read when the tag changes and now and then, so that placing costs little layout */
  private sizes = { h: 0, w: 0, tall: 0, tagged: false, at: -Infinity };
  /** where the nameplate was last put, for the plates that give way to this one */
  private spot: Box | null = null;
  private static crowd = new Set<RemotePlayer>();
  /** the off-screen marker: where it was last put, and its size, measured when its words change */
  private cueSpot: Box | null = null;
  private cueSize = { w: 0, h: 0, line: "" };
  private busy = 0;
  private job = "";
  /** where they were last seen down, and the seconds left of having been helped up */
  private fell: { x: number; z: number } | null = null;
  private up = 0;
  /** seconds left of counting them as in a fight, or on the move */
  private fight = 0;
  private travel = 0;
  /** the marker at the edge of the view that says which way, how far and what, while they cannot be seen */
  private cue = document.createElement("div");
  /** a greeting is due; seconds into the wave (-1: none), since the last one, and since the hands last did anything */
  private owed = true;
  private wave = -1;
  private since = GREET_AGAIN;
  private idle = 0;
  /** how far the arm is up, 0..1, and the arm it is */
  private lift = 0;
  private arm: Arm | null = null;
  /** how far down on one knee, 0..1; the bones that takes, and how the body's own pose left them */
  private down = 0;
  private legs: { bone: THREE.Object3D; tip: THREE.Object3D; x: number; y: number; z: number; rest: THREE.Quaternion }[] | null = null;
  private bent = false;
  /** how plainly the name shows, 0..1, and what was last written to the page */
  private near = 0;
  private shown = -1;

  constructor(public cid: string, public charId: string, public name: string, private look: HumanLook, private body: number, private parent: (zone: ZoneId) => THREE.Object3D | null, overlay: HTMLElement, private raw?: Look) {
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
    this.tag.style.cssText = "display:none;position:absolute;left:50%;bottom:100%;transform:translateX(-50%);margin-bottom:2px;padding:1px 8px 1px 6px;align-items:center;gap:4px;" +
      "border-radius:9px;border:1px solid rgba(201,160,90,.6);background:rgba(24,19,14,.8);color:#f0d9a0;font-size:11px;font-style:normal;line-height:1.5;letter-spacing:.04em;white-space:nowrap";
    this.tag.innerHTML = `<svg viewBox="0 0 48 48" width="15" height="15" aria-hidden="true" fill="none" stroke-width="5" stroke-linecap="round" stroke-linejoin="round"></svg><b style="font-weight:400"></b>`; // not a span: the plate styles those as the name
    this.plate.insertBefore(this.tag, this.plate.lastChild);
    this.plate.style.display = "none";
    overlay.appendChild(this.plate);
    this.cue.className = "vm-peer-cue";
    this.cue.style.cssText = "display:none;position:absolute;left:0;top:0;text-align:center;pointer-events:none;white-space:pre;padding:2px 9px 3px;" +
      "border-radius:10px;border:1px solid rgba(201,160,90,.6);background:rgba(24,19,14,.82);color:#f0d9a0;font-size:12px;line-height:1.35";
    this.cue.innerHTML = `<b style="display:block;font-size:13px;line-height:1">&#9650;</b><span></span>`;
    overlay.appendChild(this.cue);
    this.dress();
  }

  /** The person they chose takes over from the code-built body, as for the local player (Game.ts buildPlayer): weapon and
   *  shield stay on the rig and the skin adopts them. */
  private dress() {
    const rig = this.rig;
    this.actor?.root.parent?.remove(this.actor.root);
    this.actor?.dispose();
    this.actor = null;
    this.arm = null;
    this.legs = null;
    this.bent = false;
    this.skin?.dispose();
    this.skin = null;
    const still = () => this.rig === rig && !this.gone;
    if (!this.raw || !realSkinOn()) return this.oldBody(rig);
    rig.mesh.layers.disable(0);
    void import("../engine/people").then((m) => m.appear(rig, this.raw!, this.armour, this.lightly, still)).then((s) => {
      if (s) this.skin = s;
    }).catch(() => {
      if (!still()) return;
      rig.mesh.layers.enable(0);
      this.oldBody(rig);
    });
  }

  /** The body everyone wore before, for when the people cannot be loaded.
   *  MESHY-21: remote players wear the same Meshy hero as the local player;
   *  the KayKit adventurer is the fallback if the hero GLB fails to load. */
  private oldBody(rig: Rig) {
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
      dressAdventurer(this.body, this.look, armourFromCode(this.net?.ar)).then((a) => {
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
    const plain = lowTier();
    if (n.w !== this.weapon || plain !== this.plain) {
      this.weapon = n.w;
      this.plain = plain;
      if (this.held) this.held.parent?.remove(this.held);
      this.held = null;
      if (n.w && n.w !== "wpn_fists") {
        this.held = weaponModel(n.w);
        this.held.name = "peer-held";
        this.held.scale.multiplyScalar(k);
        // a bow is held in the left hand, as its owner sees it
        const bow = ITEMS[n.w]?.family === "bow";
        (this.actor?.handR ?? this.rig.sockets[bow ? "gripL" : "gripR"]).add(this.held);
        if (!plain) this.finer(this.held, n.w);
      }
    }
    const sh = n.sh ? n.sh : 0;
    if (sh !== this.shield) {
      this.shield = sh;
      if (this.off) this.off.parent?.remove(this.off);
      this.off = null;
      if (sh) {
        this.off = weaponModel(shieldSent(sh));
        this.off.name = "peer-shield";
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

  /** The model its owner sees in their hand takes the place of the code-built one, once it has loaded. */
  private finer(held: THREE.Object3D, id: string) {
    const fine = resolveWeapons01Held({ id });
    if (!fine) return;
    loadModel(weapons01Url(fine.file)).then((tpl) => {
      if (this.held !== held) return;
      const model = tpl.scene.clone(true), { rot, scale, at } = fine.fit;
      model.rotation.set(...rot);
      model.scale.setScalar(scale);
      model.position.set(...at);
      held.clear().add(model);
    }, () => {}); // the code-built one stays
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
      // noted as the blow arrives: after a slow frame it can be over before this one ends
      if (FIGHT.test(this.action)) this.fight = 2.5;
      const job = doing(this.action, this.dur);
      if (job) {
        this.job = job;
        this.busy = this.dur + DOING_LINGER;
      } else if (this.action === "none") this.busy = Math.min(this.busy, DOING_LINGER); // done, or broken off
      else this.busy = 0; // they have turned to something else
    }
    // crafting is done from the bag, with no action of its own
    if (crafted(this.crafts, n.cr)) {
      this.job = "Crafting";
      this.busy = CRAFT_SHOWS;
    }
    this.crafts = n.cr ?? this.crafts;
    // held for as long as the counter is open, and dropped as soon as it shuts
    if (n.tr && !n.d) {
      this.job = "Trading";
      this.busy = DOING_LINGER;
    } else if (this.job === "Trading") this.busy = 0;
    const worn = String(n.as ?? n.ar ?? "-----"), lightly = RemotePlayer.light();
    if (worn !== this.armour || lightly !== this.lightly) {
      // armour is part of the body, and so is how finely it is drawn: rebuild it, then hang the weapon and shield again
      this.armour = worn;
      this.lightly = lightly;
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

  /** Names belong to people near enough to talk to. Someone who is down keeps theirs at any distance, so that help can find them. */
  private showName(d: number, dt: number) {
    const to = this.state.dead ? 1 : 1 - THREE.MathUtils.smoothstep(d, NAME_NEAR, NAME_FAR);
    this.near += (to - this.near) * Math.min(1, dt * 6);
    const o = Math.round(this.near * 25) / 25;
    if (o !== this.shown) (this.plate.firstChild as HTMLElement).style.opacity = String((this.shown = o));
  }

  /** Two people who meet greet each other: each client sees the other one wave, once, when their hands are free and they face this way. */
  private greet(d: number, at: THREE.Vector3, busy: boolean, dt: number) {
    this.idle = busy ? 0 : this.idle + dt;
    this.since += dt;
    if (d > PARTED && this.since > GREET_AGAIN) this.owed = true;
    const s = this.state;
    const facing = d < 0.5 || ((at.x - s.x) * Math.sin(s.yaw) + (at.z - s.z) * Math.cos(s.yaw)) / d > 0.3;
    if (this.owed && d < GREET && facing && this.idle > IDLE) {
      this.owed = false;
      this.wave = this.since = 0;
    }
    if (this.wave >= 0) {
      this.wave += dt;
      // cut off before it could be read as a wave, it is still due
      if (busy && this.wave < 1) this.owed = true;
      if (busy || this.wave > WAVE) this.wave = -1;
    }
    this.lift += ((this.wave >= 0 && this.wave < WAVE - 0.35 ? 1 : 0) - this.lift) * Math.min(1, dt * (busy ? 20 : 7));
    if (this.lift < 0.01) this.lift = 0;
  }

  /** Neither the hero nor the code-built body under an armoured skin has a waving pose, so the arm is raised over whatever the body is doing. */
  private raise() {
    const a = this.actor;
    if (!this.arm) {
      // the hand that holds nothing: a shield or a bow is carried in the left
      const left = !this.net?.sh && !/bow/.test(this.net?.w ?? "");
      const bone = (n: string) => a?.root.getObjectByName("mixamorig" + (left ? "Left" : "Right") + n);
      const side = left ? "L" : "R";
      const upper = a ? bone("Arm") : this.rig.bones["arm" + side];
      const fore = a ? bone("ForeArm") : this.rig.bones["fore" + side];
      const hand = a ? bone("Hand") : this.rig.sockets["grip" + side];
      if (!upper || !fore || !hand) return;
      this.arm = { upper, fore, hand, rest: [upper.quaternion.clone(), fore.quaternion.clone()], side: left ? 1 : -1 };
    }
    const { upper, fore, hand, rest, side } = this.arm;
    rest[0].copy(upper.quaternion);
    rest[1].copy(fore.quaternion);
    const k = this.lift * this.lift * (3 - 2 * this.lift);
    aim(upper, fore, this.rig.group, 0.82 * side, 0.42, 0.25, k);
    aim(fore, hand, this.rig.group, (0.12 + 0.5 * Math.sin(this.wave * 9.5)) * side, 1, 0.12, k);
  }

  /** Puts the arm back as the clip left it: a clip only writes the bones it moves. */
  private lower() {
    if (!this.arm) return;
    this.arm.upper.quaternion.copy(this.arm.rest[0]);
    this.arm.fore.quaternion.copy(this.arm.rest[1]);
    if (!this.lift) this.arm = null;
  }

  private kneel() {
    const a = this.actor;
    if (!this.legs) {
      const find = (n: string) => (a ? a.root.getObjectByName("mixamorig" + HERO[n]) : n === "spine" ? this.rig.bones.chest : n === "head" ? this.rig.bones.head : n.startsWith("hand") ? this.rig.sockets["grip" + n.slice(-1)] : this.rig.bones[n]);
      this.legs = [];
      for (const [from, to, x, y, z] of KNEEL) {
        const bone = find(from), tip = find(to);
        if (bone && tip) this.legs.push({ bone, tip, x, y, z, rest: new THREE.Quaternion() });
      }
    }
    const k = this.down * this.down * (3 - 2 * this.down);
    for (const l of this.legs) l.rest.copy(l.bone.quaternion);
    this.rig.group.position.y -= KNEEL_DROP * k;
    for (const l of this.legs) aim(l.bone, l.tip, this.rig.group, l.x, l.y, l.z, k);
    this.bent = true;
  }

  /** Puts the knees, back and arms back as the body's own pose left them. */
  private stand() {
    if (!this.bent) return;
    for (const l of this.legs ?? []) l.bone.quaternion.copy(l.rest);
    this.bent = false;
  }

  update(dt: number, now: number, time: number, localZone: ZoneId) {
    const n = this.net;
    const g = this.rig.group;
    if (!n || !this.live(now)) {
      g.visible = false;
      this.ring.visible = false;
      this.cue.style.display = "none";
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
    this.up = Math.max(0, this.up - dt);
    // down, and then up again in the same place: someone pulled them up (where they are now is the newest word, not the
    // smoothed one, which is still on its way)
    if (this.state.dead) this.fell ??= { x: n.x, z: n.z };
    else if (this.fell) {
      this.up = gotUp(this.fell.x, this.fell.z, n.x, n.z) ? UP_FOR : 0;
      this.fell = null;
    }
    if (!g.visible) {
      this.cue.style.display = "none"; // another zone: the party list says where
      // out of sight is parted too
      this.near = 0;
      this.wave = -1;
      if (this.since > GREET_AGAIN) this.owed = true;
      this.since += dt;
      return;
    }
    g.position.set(s.x, s.y, s.z);
    g.rotation.y = s.yaw;
    if (this.ring.parent !== g.parent) g.parent!.add(this.ring);
    // just clear of the ground they stand on
    this.ring.position.set(s.x, s.y + 0.06, s.z);
    this.ring.rotation.y = s.yaw;
    this.ring.userData.down = this.state.dead;
    (this.ring.material as THREE.MeshBasicMaterial).color.setHex(this.state.dead ? RING_DOWN : this.up > 0 ? RING_UP : RING_AMBER);
    this.ring.userData.pulse = this.up / UP_FOR;
    const speed = dt > 0 ? Math.min(9, Math.hypot(s.x - ox, s.z - oz) / dt) : 0;
    this.phase += (speed / (n.sp ? 1.6 : 1.15)) * dt * Math.PI;
    if (this.action === "dead") this.at += dt;
    else if (this.action !== "none") {
      this.at = Math.min(1, this.at + dt / this.dur);
      if (this.at >= 1 && this.action !== "charge") this.action = "none";
    }
    const me = viewer(g);
    if (me) {
      const d = Math.hypot(me.x - s.x, me.z - s.z);
      this.showName(d, dt);
      this.greet(d, me, this.action !== "none" || !!n.b || !!n.d || speed > 4.5, dt);
    }
    const waving = this.wave >= 0;
    // the KayKit stand-in, worn only if the hero failed to load, has its own cheer
    const own = !this.actor || this.actor.meshy;
    const knee = kneels(this.action, this.dur);
    this.down += ((knee ? 1 : 0) - this.down) * Math.min(1, dt * 9);
    if (this.down < 0.01) this.down = 0;
    // both hands are on the one they are helping
    if (this.held) this.held.visible = this.down < 0.3;
    const family = ITEMS[n.w]?.family ?? "";
    const hp = {
      t: time, move: (speed / 4.2) * (n.sp ? 1.45 : 1), phase: this.phase, action: knee ? "none" as const : waving && !own ? "cheer" as const : this.action, at: waving && !own ? this.wave / WAVE : this.at,
      block: !!n.b && this.action === "none" && !knee, armed: !!n.w && n.w !== "wpn_fists",
      style: styleOf(family), two: secondHold(family, this.action === "gather"),
    } as const;
    this.lower();
    this.stand();
    this.fight = FIGHT.test(this.action) ? 2.5 : Math.max(0, this.fight - dt);
    this.travel = speed > 2.5 ? 1 : Math.max(0, this.travel - dt);
    this.label(s, speed > 2.5, dt);
    this.point(s);
    if (this.actor) (this.actor.meshy ? poseMeshyPlayer : poseAdventurer)(this.actor, hp, dt);
    else poseHuman(this.poser, hp, dt);
    if (own && this.lift) this.raise();
    if (own && this.down) this.kneel();
    this.skin?.sync();
  }

  /** The tag over them: an icon and a word for what they are at, easing in and out, thinning with distance like the ring. */
  private label(s: { x: number; y: number; z: number }, moving: boolean, dt: number) {
    const says = tagSays(this.state.dead, this.up, this.busy, this.job, this.fight > 0, moving);
    if (says) {
      const words = this.tag.lastChild as HTMLElement;
      if (words.textContent !== says) {
        words.textContent = says;
        (this.tag.firstChild as SVGElement).innerHTML = TAG_ICONS[says] ?? "";
        this.sizes.at = -Infinity; // a new word is a new width
      }
      this.tag.style.borderColor = this.state.dead ? "rgba(217,83,58,.95)" : says === "Fighting" ? "#b56a3c" : this.up > 0 ? "#ffe6b0" : "rgba(201,160,90,.6)";
    }
    // quick to come, a little slower to go; the last word stays on it while it fades
    // dt is wall time here (up to a second after a slow frame), so cap the ease or a stutter snaps it off
    const ease = Math.min(dt, 0.1);
    this.shownTag = says ? Math.min(1, this.shownTag + ease * 6) : Math.max(0, this.shownTag - ease * 3);
    this.tag.style.display = this.shownTag > 0 ? "flex" : "none";
    const eye = eyeCam;
    const off = eye ? _eye.setFromMatrixPosition(eye.matrixWorld).distanceTo(_at.set(s.x, s.y, s.z)) : 0;
    const near = 1 - THREE.MathUtils.smoothstep(off, this.state.dead ? RING_FADE_DOWN : RING_FADE, this.state.dead ? RING_FAR_DOWN : RING_FAR);
    this.tag.style.opacity = (near * this.shownTag).toFixed(2);
  }

  /** Puts the nameplate at its spot on screen, clear of the objective banner and of name labels, name and tag together. */
  place(x: number, y: number) {
    let at = y;
    const overlay = this.plate.parentElement;
    if (overlay) {
      const now = performance.now();
      const z = this.sizes;
      const tagged = this.shownTag > 0;
      if (!z.h || now - z.at > 250 || tagged !== z.tagged) {
        z.h = this.plate.offsetHeight;
        z.w = Math.max(this.plate.offsetWidth, tagged ? this.tag.offsetWidth : 0);
        z.tall = z.h + (tagged ? this.tag.offsetHeight + 2 : 0);
        z.tagged = tagged;
        z.at = now;
      }
      at = plateY(x, y, z.w, z.tall, bannerBox(overlay, now), [...labelBoxes(overlay), ...this.ahead(overlay)], hudBoxes(now));
      this.spot = { l: x - z.w / 2, r: x + z.w / 2, t: at - z.tall, b: at };
      RemotePlayer.crowd.add(this);
    }
    this.plate.style.transform = `translate3d(${x}px, ${at}px, 0) translate(-50%, -100%)`;
  }

  /**
   * The nameplates this one gives way to: those first placed before it, where they are on show. That order never changes,
   * so two who stand together never trade places.
   */
  private ahead(overlay: Element) {
    const boxes: Box[] = [];
    for (const p of RemotePlayer.crowd) {
      if (p === this) break;
      if (p.spot && p.plate.parentElement === overlay && p.plate.style.display !== "none") boxes.push(p.spot);
    }
    return boxes;
  }

  /** What a marker gives way to: every other partner's nameplate on show, and the markers of those placed before this one. */
  private aroundCue(overlay: Element) {
    const boxes: Box[] = [];
    let before = true;
    for (const p of RemotePlayer.crowd) {
      if (p === this) {
        before = false;
        continue;
      }
      if (p.plate.parentElement !== overlay) continue;
      if (p.spot && p.plate.style.display !== "none") boxes.push(p.spot);
      if (before && p.cueSpot && p.cue.style.display !== "none") boxes.push(p.cueSpot);
    }
    return boxes;
  }

  /** Shows, moves and words the marker: only for a partner outside the view and more than a few steps off. */
  private point(s: { x: number; y: number; z: number }) {
    const eye = eyeCam;
    let seen = true;
    if (eye) {
      _at.set(s.x, s.y + 1.1, s.z).project(eye);
      seen = _at.z < 1 && Math.abs(_at.x) < 0.95 && Math.abs(_at.y) < 0.95;
      _eye.setFromMatrixPosition(eye.matrixWorld);
    }
    const far = eye ? Math.hypot(s.x - _eye.x, s.z - _eye.z) : 0;
    if (!eye || seen || far < CUE_NEAR) {
      this.cue.style.display = "none";
      return;
    }
    eye.getWorldDirection(_fwd);
    const a = bearing(s.x - _eye.x, s.z - _eye.z, _fwd.x, _fwd.z);
    const says = cueSays(tagSays(this.state.dead, this.up, this.busy, this.job), this.fight > 0, this.travel > 0);
    const name = (this.plate.firstChild as HTMLElement).textContent;
    const line = `${name} \u00b7 ${Math.round(far)} m${says ? `\n${says}` : ""}`; // the job on its own line keeps it narrow
    const words = this.cue.lastChild as HTMLElement;
    if (words.textContent !== line) words.textContent = line;
    (this.cue.firstChild as HTMLElement).style.transform = `rotate(${a.toFixed(2)}rad)`;
    this.cue.style.borderColor = this.state.dead ? "rgba(217,83,58,.95)" : "rgba(201,160,90,.6)";
    const w = window.innerWidth;
    const h = window.innerHeight;
    this.cue.style.display = "";
    const x = Math.round(w * (0.5 + CUE_X * Math.sin(a)));
    let y = Math.round(h * (CUE_MID - CUE_Y * Math.cos(a)));
    const overlay = this.cue.parentElement;
    if (overlay) {
      RemotePlayer.crowd.add(this);
      const z = this.cueSize;
      if (!z.w || z.line !== line) this.cueSize = { w: this.cue.offsetWidth, h: this.cue.offsetHeight, line };
      const { w: wide, h: tall } = this.cueSize;
      // partners off the same way would otherwise share one spot: give way just as nameplates do
      const now = performance.now();
      // a marker is all there is to see of them, so it never stays in behind the HUD either
      const hud = hudBoxes(now);
      y = plateY(x, y + tall / 2, wide, tall, bannerBox(overlay, now), [...this.aroundCue(overlay), ...hud], hud) - tall / 2;
      this.cueSpot = { l: x - wide / 2, r: x + wide / 2, t: y - tall / 2, b: y + tall / 2 };
    }
    this.cue.style.transform = `translate3d(${x}px, ${y}px, 0) translate(-50%, -50%)`;
  }

  remove() {
    this.gone = true;
    this.actor?.dispose();
    this.skin?.dispose();
    this.skin = null;
    this.rig.group.parent?.remove(this.rig.group);
    this.plate.remove();
    RemotePlayer.crowd.delete(this);
    this.cue.remove();
    this.ring.parent?.remove(this.ring);
    (this.ring.material as THREE.Material).dispose();
  }
}
