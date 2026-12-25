import * as THREE from "three";
import { blow, blowsFor, hash3, heapFits, isLode, isOre, LAYERS, layerAt, type Matter, MATTER, PLACEABLE, SEASON_DAYS } from "../data/strata.ts";
import { DigView, LAMPLIGHT, LAMPLIGHT_NIGHT, type Lawn, sidesOf } from "../engine/digMesh.ts";
import type { Plants } from "../engine/kit.ts";
import { loadModel } from "../engine/models.ts";
import type { Particles } from "../engine/particles.ts";
import { DigField } from "../world/digField.ts";
import type { Root, Sign } from "../world/geology.ts";
import { landRefusal, wallGround } from "../world/digProtection.ts";
import { Finds } from "../world/digFinds.ts";
import { toCut, toFill, toTamp } from "../world/levelling.ts";
import { DigSound, type Ears } from "./digSound.ts";
import { pointInPlot } from "../systems/homestead.ts";
import type { GroundChange, GroundResult, GroundSave } from "../../net/dig-save.ts";
import { type Aim, type Cell, EYE_GAP, LAMP, regionOf, STEP } from "../world/digField.ts";

/** Mining by hand: what the player aims at, each blow, putting ground back, lamps, and moving about below the grass. */
export const REACH = 3.4;
export const SWING = 0.55;
/** Hands and a rough sense of the rock come first; hearing ore through it comes with experience. */
export const PROSPECT_LEVEL = 3;
export const LAMP_COST = [["mat_wood", 1], ["mat_fibre", 1]] as const;
const LAMP_ID = "lamp";
const GRAVITY = 22;
/** Held down, ground goes on being put back: how long until the second block, and between those after it. */
const LAY_FIRST = 0.36, LAY_EACH = 0.26;
/** How long the block about to be put down is shown after another has been chosen. */
const SHOWN = 2.5;
/** How long the panel outlasts the last ground worth working, so that its buttons do not come and go under a thumb. */
const LINGER = 0.8;
/** Grass keeps this far from a hole, whose edge is worn back a little past its block. */
const VERGE = 0.5;
/** A level is let go by whoever climbs or falls this far from it. */
const LEVEL_FAR = 6;
const ease = (v: number, from: number, to: number) => THREE.MathUtils.smoothstep(v, from, to);
/** The light round an open side of the block in hand: a line as fine near by as far off, and a breath of light inside it. */
const EDGE = `#include <color_fragment>
  vec2 px = fwidth(vUv) + 1e-5, inward = min(vUv, 1. - vUv), off = (inward - max(px * 1.5, vec2(.01))) / px;
  diffuseColor.a = max(.6 * clamp(.5 - min(off.x, off.y), 0., 1.), .045 * pow(max(0., 1. - min(inward.x, inward.y) / .1), 2.));`;
/** What breaks rock of each hardness, by the names players know: short, for the button on a phone. */
const NEEDS: Record<number, string> = { 1: "a Stone Pick", 2: "a Stone Pick", 3: "a Copper Pick", 4: "an Iron Pick" };
const PALE = new THREE.Color(0xffe6c0);
/** The blocks of grass round a sign of ore that are bare. */
const BARREN = [-2, -1, 0, 1, 2].flatMap((a) => [-2, -1, 0, 1, 2].map((c) => [a, c])).filter(([a, c]) => Math.hypot(a, c) < 2.4);

/** Would a block here be put down on this body? */
const within = ([i, j, l]: Cell, b: Body, tall: number) => b.x > i - 0.3 && b.x < i + 1.3 && b.z > l - 0.3 && b.z < l + 1.3 && b.y < j + 0.98 && b.y + tall > j + 0.02;

export type DigHud = {
  /** Metres under the grass, and the layer that is; null while on the surface. */
  depth: number | null; layer: string;
  /** What the next block put down will be, and how many there are. */
  choice: { id: string; name: string; n: number } | null; choices: number;
  canClimb: boolean;
  /** One height is being held: see world/levelling.ts. */
  level: boolean;
};
export type Body = { x: number; y: number; z: number };
export type Prompt = { text: string; can: boolean; /** it may not be done, or not with this tool, and the text says why: not merely nothing left to do */ barred?: boolean };
type Store = { load: () => Promise<GroundSave>; change: (c: GroundChange) => Promise<GroundResult> };
export type DigHost = {
  root: THREE.Object3D;
  ground: { bounds: DigField["bounds"]; waterAt: (x: number, z: number) => number; lawnAt: (x: number, z: number) => Lawn; hide: (a: number, b: number, gone: boolean) => void };
  heightAt: (x: number, z: number) => number;
  lawnMaterial: THREE.Material;
  low: boolean;
  groundAt: (x: number, z: number) => number;
  gate: () => boolean;
  /** What stands on the land to be gathered; ore among it is the top of a vein. */
  nodes: readonly { kind: string; x: number; z: number }[];
  /** Something with its own collision stands here: a trunk, a boulder, a seam. */
  standing: (x: number, z: number) => boolean;
  /** Trees that some presets leave out: see `landRefusal`. */
  trees?: () => readonly { x: number; z: number; scale: number }[];
  /** The turf has changed on this block or, where none is named, anywhere: what grows there has to be looked at again. */
  turf: (at?: Cell) => void;
  /** The nearest spot to this with room to stand, or null in the river. */
  clear: (x: number, z: number) => { x: number; z: number } | null;
  count: (id: string) => number;
  /** Which very pick, or whatever else, is in the hand. */
  tool: () => string | undefined;
  tall: () => number;
  /** How dark it is under the sky: 0 by day, 1 at night. */
  night: () => number;
  /** Everybody a block must not be put down on. */
  others: () => readonly Body[];
  dust: Particles; sparks: Particles;
  audio: Ears;
  /** What a block gave, beside where it was, with the colour of the stuff itself. */
  floater: (text: string, x: number, y: number, z: number, color: number) => void;
  say: (text: string) => void;
  /** A hint, shown the first time its moment comes and never again. */
  tip: (id: "dig" | "vein" | "under" | "iron" | "flat") => void;
  /** Ore gave way under the pick here. */
  struck: (x: number, z: number) => void;
  result: (r: GroundResult) => void;
  failed: (e: unknown) => void;
  shake: (n: number) => void;
  /** The view goes into the miner's own eyes, or comes back out of them. Told at once, so the look can be carried over. */
  lens: (eyes: boolean) => void;
};

/** One plain, uncompressed geometry from a model's meshes, with each material's colour on its vertices. */
export function plainGeometry(scene: THREE.Object3D, tinted: boolean) {
  const pos: number[] = [], nor: number[] = [], col: number[] = [], v = new THREE.Vector3(), nm = new THREE.Matrix3();
  scene.updateMatrixWorld(true);
  scene.traverse((o) => {
    const m = o as THREE.Mesh;
    if (!m.isMesh) return;
    const g = m.geometry, p = g.getAttribute("position"), n = g.getAttribute("normal"), mat = m.material as THREE.MeshStandardMaterial;
    const c = mat.color.clone();
    if (mat.emissive && mat.emissiveIntensity > 0 && mat.emissive.getHex()) c.copy(mat.emissive).multiplyScalar(2.6);
    nm.getNormalMatrix(m.matrixWorld);
    for (let k = 0, end = g.index?.count ?? p.count; k < end; k++) {
      const i = g.index ? g.index.getX(k) : k;
      v.fromBufferAttribute(p, i).applyMatrix4(m.matrixWorld);
      pos.push(v.x, v.y, v.z);
      v.fromBufferAttribute(n, i).applyMatrix3(nm).normalize();
      nor.push(v.x, v.y, v.z);
      if (tinted) col.push(c.r, c.g, c.b);
    }
  });
  const g = new THREE.BufferGeometry();
  g.setAttribute("position", new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute("normal", new THREE.Float32BufferAttribute(nor, 3));
  if (tinted) g.setAttribute("color", new THREE.Float32BufferAttribute(col, 3));
  return g;
}

/** Three stages of cracks, drawn once. */
function crackTextures() {
  return [0, 1, 2].map((stage) => {
    const c = document.createElement("canvas");
    c.width = c.height = 128;
    const g = c.getContext("2d")!;
    g.lineCap = "round";
    const arms = 5 + stage * 2, r = (n: number, s: number) => hash3(n, stage > 0 ? 1 : 0, s, 51);
    for (let a = 0; a < arms; a++) {
      let ang = (a / arms) * Math.PI * 2 + r(a, 1), x = 64, y = 64;
      const steps = 2 + stage;
      for (let k = 0; k < steps; k++) {
        const nx = x + Math.cos(ang) * (11 + r(a * 7 + k, 2) * 8), ny = y + Math.sin(ang) * (11 + r(a * 7 + k, 3) * 8);
        for (const [w, style, o] of [[3.6 - k * 0.6, "rgba(18,12,16,0.85)", 0], [1.1, "rgba(226,204,168,0.4)", 1.5]] as const) {
          g.lineWidth = Math.max(0.8, w);
          g.strokeStyle = style;
          g.beginPath(); g.moveTo(x + o, y + o); g.lineTo(nx + o, ny + o); g.stroke();
        }
        x = nx; y = ny;
        ang += (r(a * 5 + k, 4) - 0.5) * 1.5;
      }
    }
    const t = new THREE.CanvasTexture(c);
    t.colorSpace = THREE.SRGBColorSpace;
    return t;
  });
}

export class Digging {
  readonly field: DigField;
  readonly swing = SWING;
  readonly heapFits = heapFits;
  readonly view: DigView;
  private readonly host: DigHost;
  private store: Store | null = null;
  private epoch = 0;
  private saving: Promise<void> = Promise.resolve();
  private unsaved: { c: Cell; was: number | undefined; take: GroundChange["take"] }[] = [];
  /** The heaps of spoil left since this world was entered, and the block each came out of. */
  private heaps: { id: string; at: Cell }[] = [];
  private aimed: Aim | null = null;
  /** The block aimed at is one that may not be dug. */
  private refused = false;
  private wear: { key: string; hits: number } | null = null;
  private readonly finds = new Finds();
  private readonly sounds: DigSound;
  /** The height being held while levelling: blocks from this one up are in the way, those below it are missing. */
  private level: number | null = null;
  /** While levelling: the next gap to fill, and whether the block aimed at is turf to be beaten flat. */
  private gap: Cell | null = null;
  private turf = false;
  /** While levelling: where a lamp would hang, which is wherever the miner looks. */
  private hook: Cell | null = null;
  /** The button that puts ground back is down, and how long until it lays another. */
  private laying = false;
  private layT = 0;
  private denied = false;
  private showT = 0;
  private panelT = 0;
  /** How brightly the miner's own lamp burns, 0..1: the rock, the hands and the body are all lit by it. */
  glow = 0;
  private picked = "";
  private feet: number | null = null;
  private shown = NaN;
  private fall = 0;
  private way: Body | null = null;
  private snugT = 0;
  /** In a passage too low for a camera behind the shoulder: the game looks through the miner's own eyes. */
  get snug() { return this.tight; }
  private set snug(on: boolean) {
    if (on === this.tight) return;
    this.tight = on;
    this.host.lens(on);
  }
  private tight = false;
  private listened = 0;
  private readonly outline: THREE.Mesh<THREE.BufferGeometry, THREE.MeshBasicMaterial>;
  /** The block the light lies on; empty once the ground there has changed. */
  private lit = "";
  /** Where the next block will be put, and the height being held. */
  private readonly ghost: THREE.Mesh<THREE.BoxGeometry, THREE.MeshBasicMaterial>;
  private readonly plane: THREE.LineSegments;
  private readonly crack: THREE.Mesh<THREE.BufferGeometry, THREE.MeshBasicMaterial>;
  private cracks: THREE.Texture[] = [];
  private readonly dark: THREE.Mesh;
  private lampMesh: THREE.InstancedMesh | null = null;
  private lampGeo: THREE.BufferGeometry | null = null;
  private plants: { mesh: THREE.Mesh; box: THREE.Box3 | undefined; own: Plants | undefined; /** How far a tuft's blades stand from its root. */ reach: number }[] | null = null;
  private undo: (() => void)[] = [];
  /** The seams and rocks of ore that stand in the open. */
  private readonly tops: readonly Root[];
  private hintT = 0;
  /** Loose ore in the grass: all there is on this land, what is left of it round about, and where the player was when that was looked for. */
  private loose: readonly Sign[] = [];
  private signs: readonly Sign[] = [];
  private signsAt: { x: number; z: number } | null = null;

  constructor(host: DigHost) {
    this.host = host;
    this.sounds = new DigSound(host.audio);
    const height = host.heightAt;
    this.field = new DigField(height, host.ground.bounds, landRefusal({ height, water: host.ground.waterAt, plot: pointInPlot, gate: host.gate, trees: host.trees }));
    this.tops = host.nodes.flatMap(({ kind, x, z }) => (isLode(kind) ? [{ ore: kind, x, z }] : []));
    this.field.lie(this.field.seed, wallGround, this.tops);
    const lump = new THREE.OctahedronGeometry(0.2, 0);
    this.view = new DigView(this.field, { lawnMaterial: host.lawnMaterial, lawnAt: host.ground.lawnAt, hide: host.ground.hide, lump, maxLumps: host.low ? 48 : 160, coarse: host.low });
    // nothing flies into a pack before it is known to be in it
    this.view.held = (cell) => this.waiting(cell);
    host.root.add(this.view.group);
    // both lie on the ground just as it is drawn, so rock never hides them, and whoever stands before them does; flat as they are, one drawing shows both sides
    const laid = { transparent: true, depthWrite: false, side: THREE.DoubleSide, forceSinglePass: true, polygonOffset: true, polygonOffsetFactor: -4, polygonOffsetUnits: -4 };
    // one flat patch of ground for each of `sides` sides, its corners in the order that sidesOf tells them
    const patch = (sides: number) => {
      const of = (corners: readonly number[]) => Array.from({ length: sides }, (_, k) => corners.map((c) => c + k * 4)).flat(), uv = Array.from({ length: sides }, () => [0, 0, 1, 0, 0, 1, 1, 1]).flat();
      return new THREE.BufferGeometry().setIndex(of([0, 1, 2, 2, 1, 3])).setAttribute("position", new THREE.Float32BufferAttribute(new Float32Array(sides * 12), 3)).setAttribute("uv", new THREE.Float32BufferAttribute(uv, 2));
    };
    this.outline = new THREE.Mesh(patch(6), new THREE.MeshBasicMaterial({ ...laid, fog: false }));
    this.outline.material.defines = { USE_UV: "" };
    this.outline.material.onBeforeCompile = (shader) => { shader.fragmentShader = shader.fragmentShader.replace("#include <color_fragment>", EDGE); };
    this.outline.renderOrder = 5;
    this.crack = new THREE.Mesh(patch(1), new THREE.MeshBasicMaterial(laid));
    // seen only from below ground, past the last piece of rock that has been drawn: the dark, never the sky
    this.dark = new THREE.Mesh(new THREE.LatheGeometry([new THREE.Vector2(0, -80), new THREE.Vector2(30, -80), new THREE.Vector2(30, 0)], 20), new THREE.MeshBasicMaterial({ color: 0x08060d, side: THREE.DoubleSide, fog: false }));
    this.ghost = new THREE.Mesh(new THREE.BoxGeometry(0.98, 0.98, 0.98), new THREE.MeshBasicMaterial({ transparent: true, opacity: 0.34, depthWrite: false, fog: false }));
    const grid: number[] = [];
    for (let k = -4; k <= 5; k++) grid.push(k, 0, -4, k, 0, 5, -4, 0, k, 5, 0, k);
    this.plane = new THREE.LineSegments(new THREE.BufferGeometry().setAttribute("position", new THREE.Float32BufferAttribute(grid, 3)),
      new THREE.LineBasicMaterial({ color: 0xffd9a0, transparent: true, opacity: 0.3, depthWrite: false, fog: false }));
    this.ghost.renderOrder = this.plane.renderOrder = 4;
    for (const o of this.marks()) { o.visible = false; o.frustumCulled = false; host.root.add(o); }
    this.outline.name = "dig-aim"; this.crack.name = "dig-crack"; this.dark.name = "dig-dark"; this.ghost.name = "dig-ghost"; this.plane.name = "dig-level";
    void loadModel("/models/over_ore_lump_a.glb").then((t) => this.view.setLump(plainGeometry(t.scene, false)), () => {});
    void loadModel("/models/shared_prop_lamp_miner.glb").then((t) => { this.lampGeo = plainGeometry(t.scene, true); this.syncLamps(); }, () => {});
  }

  private marks() { return [this.outline, this.crack, this.dark, this.ghost, this.plane]; }

  /** Whose ground this is. Only a single-player world is dug: a shared one has no way to agree on the holes yet. */
  async open(store: Store | null, world = "") {
    const mine = ++this.epoch;
    this.close();
    this.store = null;
    if (!store) return;
    // a world's veins come from its own id, the same on every visit
    this.field.seed = [...world].reduce((n, ch) => (Math.imul(n, 31) + ch.charCodeAt(0)) | 0, 7) >>> 8;
    this.field.season = Math.floor(Date.now() / 86400000 / SEASON_DAYS);
    const saved = await store.load();
    if (mine !== this.epoch) return;
    const { minX, maxX, minZ, maxZ } = this.field.bounds;
    this.loose = this.strewn((minX + maxX) / 2, (minZ + maxZ) / 2, Math.hypot(maxX - minX, maxZ - minZ) / 2);
    this.barren = new Set(this.loose.flatMap(({ at: [i, , l] }) => BARREN.map(([a, c]) => i + a + "," + (l + c))));
    this.field.loadStarterCut(saved.starter);
    for (const part of saved.parts) this.field.load(part);
    this.store = store;
    if (this.field.size) { this.view.refresh(); this.syncLamps(); }
    this.host.turf();
    this.clearPlants();
  }
  close() {
    this.field.clear();
    this.view.reset();
    for (const u of this.undo.splice(0).reverse()) u();
    this.aimed = this.wear = this.way = null;
    this.unsaved = [];
    this.heaps = [];
    this.feet = this.signsAt = null;
    this.signs = this.loose = [];
    this.barren = new Set();
    this.host.turf();
    this.snug = this.laying = false;
    this.level = this.gap = this.hook = null;
    this.glow = this.showT = this.panelT = 0;
    this.lit = "";
    this.finds.forget();
    for (const o of this.marks()) o.visible = false;
    this.syncLamps();
  }
  dispose() {
    this.epoch++;
    this.close();
    this.view.dispose();
    for (const o of [...this.marks(), this.lampMesh] as (THREE.Mesh | null)[]) if (o) { o.removeFromParent(); o.geometry.dispose(); (o.material as THREE.Material).dispose(); }
    for (const t of this.cracks) t.dispose();
  }
  get active() { return !!this.store; }
  /** The loose ore that lies about there: where a vein comes up, unless something stands on it. */
  strewn(x: number, z: number, far: number) { return this.field.signs(x, z, far).filter(({ at: [i, , l] }) => !this.host.standing(i + 0.5, l + 0.5)); }

  // ---------------------------------------------------------------- where the player is
  /** Under the ground far enough that nothing on the surface can touch or reach them. */
  deep(p: Body) { return this.active && p.y < this.field.height(p.x, p.z) - 2.6; }
  under(p: Body) { return this.active && this.field.below(p.x, p.y, p.z); }
  /** Too little room for a camera behind the shoulder: rock close overhead, or walls on most sides. */
  private cramped(p: Body) {
    if (!this.under(p) || p.y > this.field.height(p.x, p.z) - 1.4) return false;
    if (this.field.roof(p.x, p.y + 1, p.z, 3) < Infinity) return true;
    let open = 0;
    for (let n = 0; n < 8; n++) {
      const c = Math.cos(n * Math.PI / 4), s = Math.sin(n * Math.PI / 4), j = Math.floor(p.y + 1.6);
      if (![0.8, 1.5, 2.2].some((d) => this.field.solid(Math.floor(p.x + c * d), j, Math.floor(p.z + s * d)))) open++;
    }
    return open < 6;
  }
  near(p: Body) { return this.active && (this.field.near(p.x, p.z) || this.under(p)); }
  /** The ground as it lies now for whatever walks on it under the sky, where somebody has changed it. */
  top(x: number, z: number) { return this.active && this.field.near(x, z, 0) ? this.field.surface(x, z) : undefined; }
  /** The side of a hole, or of something built: too high a step, or too deep a drop, for feet at `y`. */
  wall(x: number, z: number, y: number) { return this.active && this.field.near(x, z, 1) && Math.abs(this.field.surface(x, z) - y) > 1.2; }

  walk(px: number, pz: number, p: Body) {
    const y = this.stance(p), tall = this.host.tall(), w = this.field.walk(px, pz, p.x, p.z, y, tall);
    p.x = w.x;
    p.z = w.z;
    const up = this.field.reachFloor(w.x, y, w.z);
    if (up > y + 0.3 && up <= y + STEP && !this.field.fits(w.x, y, w.z, tall)) {
      this.feet = up;
      this.shown = p.y;
      this.perch = true;
      this.fall = 0;
    }
  }
  /** Held up by the edge being stepped onto, until the body's middle is over it too. */
  private perch = false;
  private stance(p: Body) { return this.feet !== null && p.y === this.shown ? this.feet : p.y; }
  /** The height to draw the player at: a stride up a block is eased, a drop falls. */
  stand(p: Body, dt: number) {
    let feet = this.stance(p);
    const dug = () => this.field.near(p.x, p.z, 0) || this.field.below(p.x, feet, p.z);
    const shut = dug() ? this.field.freed(p.x, feet, p.z, this.host.tall()) : null;
    if (shut) { Object.assign(p, shut); feet = this.shown = shut.y; }
    const eased = p.y === this.shown, col = dug();
    let floor = col ? this.field.floor(p.x, feet, p.z) : this.host.groundAt(p.x, p.z);
    const edge = this.perch && eased && floor < feet - 0.3 ? this.field.reachFloor(p.x, feet, p.z) : -Infinity;
    if (edge >= feet - 0.3) floor = edge;
    else this.perch = false;
    if (floor >= feet - 0.3) { feet = floor; this.fall = 0; }
    else {
      this.fall = Math.min(24, this.fall + GRAVITY * dt);
      feet = Math.max(floor, feet - this.fall * dt);
    }
    if (col) {
      const at = this.field.clearOf(p.x, feet, p.z, this.host.tall());
      if (at) { p.x = at.x; p.z = at.z; }
    }
    this.feet = feet;
    this.shown = eased && feet > p.y && feet - p.y < 1.6 ? Math.min(feet, p.y + Math.max(0.5 * dt, (feet - p.y) * (1 - Math.exp(-dt * 14)))) : feet;
    if (feet - this.shown < 0.01) this.shown = feet;
    return this.shown;
  }
  /** How far a camera can sit back from `t` along `d` before it meets rock. */
  boom(t: THREE.Vector3, dx: number, dy: number, dz: number, far: number) {
    const hit = this.field.aim([t.x, t.y, t.z], [dx, dy, dz], far + 0.3);
    if (!hit) return far;
    // back to the face that was met
    let s = 0;
    for (; s < far; s += 0.1) if (this.field.solid(Math.floor(t.x + dx * s), Math.floor(t.y + dy * s), Math.floor(t.z + dz * s))) break;
    return Math.max(0.5, s - 0.35);
  }
  /** The smoothed rock stands proud of its block, so the eye keeps further from a wall or roof than the shoulders do. */
  eye(p: Body, y: number) {
    return this.field.eye(p.x, y, p.z);
  }
  ceiling(p: Body) { return this.under(p) ? this.field.roof(p.x, p.y + 0.5, p.z, 6) - (EYE_GAP - 0.16) : Infinity; }
  cameraFloor(x: number, z: number, y: number) { return this.field.near(x, z, 0) ? this.field.floor(x, y, z) : this.field.height(x, z); }

  // ---------------------------------------------------------------- aiming
  private rooted(c: Cell) { return this.field.depth(...c) < 3 && this.host.standing(c[0] + 0.5, c[2] + 0.5); }
  /** What keeps ground out of an open block: a lamp, whatever is rooted there, or somebody standing in it. */
  private taken(c: Cell, p: Body | null) {
    return this.field.change(...c) === LAMP ? "A lamp hangs there. Take it down first."
      : this.rooted(c) ? "Something stands on this ground."
      : this.host.others().some((o) => within(c, o, 1.6)) ? "Something is in the way."
      : p && within(c, p, this.host.tall()) ? "You are standing there." : null;
  }
  private refusal(c: Cell) { return this.field.digIssue(c) ?? (this.rooted(c) ? "Something stands on this ground." : null); }
  /** What a swing would do now, or null when it would only be a swing. */
  look(p: Body, eye: number, dir: readonly [number, number, number], pitch: number, power: number): Prompt | null {
    this.aimed = this.gap = this.hook = null;
    this.refused = this.turf = false;
    if (!this.active) return null;
    const under = this.under(p);
    if (this.level !== null) {
      if (this.choice()?.id === LAMP_ID) this.hook = this.field.aim([p.x, eye, p.z], dir, REACH)?.before ?? null;
      return this.lookLevel(p, [p.x, eye, p.z], dir, this.level, power);
    }
    // walking about with a pick in hand should not offer to dig up every step of the way
    if (!under && pitch < (power ? 0.38 : 0.75) && !this.field.near(p.x + dir[0] * 2, p.z + dir[2] * 2, 1)) return null;
    const aim = this.field.aim([p.x, eye, p.z], dir, REACH);
    return aim && this.offer(aim, power, under);
  }
  /** While levelling the miner need not aim: whatever is next in front of them is taken. */
  private lookLevel(p: Body, eye: readonly [number, number, number], dir: readonly number[], level: number, power: number): Prompt {
    const f = this.field, may = (c: Cell) => !this.refusal(c), can = (c: Cell) => blow(f.matter(...c)!, power) > 0 && may(c);
    // one that can be filled from here comes before a nearer one at the miner's own feet, or with a lamp in it
    this.gap = toFill(f, eye, dir, level, (c) => !this.taken(c, p)) ?? toFill(f, eye, dir, level, (c) => !this.rooted(c));
    const cut = toCut(f, eye, dir, level, can), turf = cut && can(cut.cell) ? null : toTamp(f, eye, dir, level, may);
    if (turf) {
      this.aimed = turf;
      this.turf = true;
      return { text: "Beat the turf flat", can: true };
    }
    if (cut) return this.offer(cut, power, true)!;
    const why = this.gap && this.taken(this.gap, p);
    return { text: why ?? (this.gap ? "Low ground ahead can be filled" : "Level here"), can: false, barred: !!why };
  }
  private offer(aim: Aim, power: number, under: boolean): Prompt | null {
    this.aimed = aim;
    const m = this.field.matter(...aim.cell)!, d = MATTER[m], why = this.refusal(aim.cell);
    this.refused = !!why;
    // empty hands have not asked: only somebody with a pick, or already in a hole, is told why not
    if (why) return power || under ? { text: why, can: false, barred: true } : null;
    if (!blow(m, power)) {
      if (m === "iron") this.host.tip("iron");
      return { text: `${d.name} · needs ${NEEDS[d.tier] ?? `a tier ${d.tier} pick`}`, can: false, barred: true };
    }
    if (power && !under) this.host.tip("dig");
    const left = blowsFor(m, power), done = this.wear?.key === aim.cell.join() ? this.wear.hits : 0;
    const sign = under || isOre(m) ? undefined : this.signs.find(({ at }) => Math.hypot(at[0] - aim.cell[0], at[2] - aim.cell[2]) < 2.3);
    const more = done ? ` · ${Math.max(1, Math.ceil(left - done / blow(m, power)))} left` : sign ? ` · loose ${MATTER[sign.ore].name.toLowerCase()} here` : "";
    return { text: `${d.rock > 0.5 ? "Mine" : "Dig"} ${d.name.toLowerCase()}${more}`, can: true };
  }
  get target() { return this.aimed; }
  /** Nothing is aimed at until `look` finds a block again, so no block is put back where the player was looking earlier. */
  forget() { this.aimed = this.gap = this.hook = null; }
  /** Holds the ground to the height the miner stands at, or lets it go again. */
  flatten(p: Body) {
    if (!this.active) return;
    this.level = this.level === null ? Math.round(this.stance(p)) : null;
    if (this.level !== null) this.host.tip("flat");
  }

  // ---------------------------------------------------------------- the blow
  private face(a: Aim) {
    const [i, j, l] = a.cell, b = a.before ?? [i, j + 1, l], n = [b[0] - i, b[1] - j, b[2] - l];
    return { n, x: i + 0.5 + n[0] * 0.52, y: j + 0.5 + n[1] * 0.52, z: l + 0.5 + n[2] * 0.52 };
  }
  strike(p: Body, power: number, level: number) {
    const a = this.aimed;
    if (!a || !this.store || this.refusal(a.cell)) return;
    const m = this.field.matter(...a.cell);
    if (!m) return;
    const d = MATTER[m], worth = blow(m, power), key = a.cell.join(), at = this.face(a);
    if (this.turf) return this.tamp(a.cell, at);
    if (!worth || this.waiting(key)) return;
    if (this.wear?.key !== key) this.wear = { key, hits: 0 };
    this.wear.hits += worth;
    const chips = this.wear.hits >= d.hits ? 22 : 9;
    this.host.dust.burst(chips, at.x, at.y, at.z, 2.4, d.color, 0.7, d.rock > 0.5 ? 0.12 : 0.2, { up: 1.4, grav: 9 });
    if (d.rock > 0.5) this.host.sparks.burst(isOre(m) ? 10 : 4, at.x, at.y, at.z, 3, isOre(m) ? d.color : 0xffe0b0, 0.3, 0.09, { up: 1.5 });
    this.host.shake(d.rock > 0.5 ? 0.07 : 0.03);
    const spot = { pos: new THREE.Vector3(at.x, at.y, at.z) };
    if (this.wear.hits < d.hits) return this.sounds.blow(m, false, spot);
    this.wear = null;
    const was = this.field.change(...a.cell);
    if (!this.field.dig(a.cell)) return;
    this.sounds.blow(m, true, spot);
    this.redraw(a.cell);
    this.reveal(a.cell, m, p);
    this.listen(a.cell, p, level);
    this.commit(a.cell, was, { tier: d.tier, pick: this.host.tool(), x: a.cell[0] + 0.5, z: a.cell[2] + 0.5, give: { id: d.item, n: d.yield, rubble: !isOre(m) } }, (r) => {
      if (r.got) this.host.floater(`+${r.got} ${d.name}`, at.x, at.y + 0.5, at.z, d.color);
      if (r.dropped) this.host.floater(`${r.dropped} ${d.name} left on the ground`, at.x, at.y + 0.8, at.z, d.color);
      if (r.dropped && !r.got) this.view.leave(a.cell);
      if (isOre(m)) this.host.struck(a.cell[0] + 0.5, a.cell[2] + 0.5);
    });
  }
  private tamp(c: Cell, at: { x: number; y: number; z: number }) {
    const was = this.field.change(...c), m = this.waiting(c.join()) ? null : this.field.tamp(c);
    if (!m) return;
    this.sounds.laid(m);
    this.host.dust.burst(10, at.x, at.y, at.z, 1.6, MATTER[m].color, 0.6, 0.22, { up: 0.6, grav: 5 });
    this.redraw(c);
    this.commit(c, was, { tier: 0, x: c[0] + 0.5, z: c[2] + 0.5 });
  }
  /** Tells of what has just come to light: a vein, or a hollow behind the rock. */
  private reveal(c: Cell, was: Matter, p: Body) {
    const f = this.field, i = Math.floor(p.x), j = Math.floor(p.y + 0.5), l = Math.floor(p.z);
    const { vein, hollow } = this.finds.after(f, c, was, f.change(i, j, l) === undefined && f.depth(i, j, l) > 1);
    if (vein) {
      const { name, color } = MATTER[vein.ore], [x, y, z] = [0, 1, 2].map((k) => (c[k] + vein.at[k]) / 2 + 0.5);
      this.sounds.find(vein.ore);
      this.host.sparks.burst(26, x, y, z, 2.2, color, 0.9, 0.1, { up: 1.2, grav: 3 });
      this.host.floater(`${name} vein`, x, y + 0.3, z, color);
    }
    if (hollow) {
      this.sounds.gust(hollow === "cavern");
      this.host.say(hollow === "cavern" ? "Cold air pours out. A great hollow lies behind the rock." : "Cold air comes through. The rock is hollow here.");
    }
  }
  private commit(c: Cell, was: number | undefined, change: Omit<GroundChange, "region" | "save">, done?: (r: GroundResult) => void) {
    const store = this.store, region = regionOf(c);
    if (!store) return;
    const mine = this.epoch, entry = { c, was, take: change.take };
    this.unsaved.push(entry);
    // One at a time, each saving only what has been paid for: later blows wait their turn and may still fail.
    this.saving = this.saving.then(() => {
      if (mine !== this.epoch) return Promise.reject(new Error("left"));
      const heaps = this.heaps.filter(({ at }) => at.every((v, k) => Math.abs(v - c[k]) < (k === 1 ? 3 : 4))).map(({ id }) => id);
      return store.change({ ...change, heaps, region, save: this.field.saveWithout(region, this.unsaved.slice(1)) });
    }).then((r) => {
      if (mine !== this.epoch) return;
      this.unsaved.shift();
      if (r.heap && !this.heaps.some(({ id }) => id === r.heap)) this.heaps.push({ id: r.heap, at: c });
      this.host.result(r);
      done?.(r);
    }, (e) => {
      if (mine !== this.epoch) return;
      // nothing was saved, so nothing happened: the block goes back unless it has changed again since
      this.unsaved.shift();
      const next = this.unsaved.find((u) => u.c.join() === c.join());
      if (next) next.was = was; else { this.field.revert(c, was); this.regrow(); this.redraw(c); }
      this.host.failed(e);
    });
  }
  /** Something has been built or taken down: no loose ore lies under a floor. */
  built() { this.signsAt = null; }
  private waiting(cell: string) { return this.unsaved.some((u) => u.c.join() === cell); }
  /** Shows a block that has changed: the ground itself, what grew on it, and the lamps. */
  redraw(c: Cell) {
    this.view.touch(c);
    this.lit = "";
    if (Math.abs(this.field.depth(...c)) < 1.6) { this.clearPlants(c); this.signsAt = null; }
    this.syncLamps();
  }
  /** A practised miner hears metal ring through the rock. */
  private listen(c: Cell, p: Body, level: number) {
    if (level < PROSPECT_LEVEL || ++this.listened % 4) return;
    let best: { d: number; c: Cell; m: Matter } | null = null;
    for (let i = -6; i <= 6; i++) for (let j = -6; j <= 6; j++) for (let l = -6; l <= 6; l++) {
      const d = Math.hypot(i, j, l);
      if (d > 6.5 || d < 1.6 || (best && d >= best.d)) continue;
      const at: Cell = [c[0] + i, c[1] + j, c[2] + l], m = this.field.matter(...at);
      if (m && isOre(m)) best = { d, c: at, m };
    }
    if (!best) return;
    const dy = best.c[1] + 0.5 - (p.y + 1), dx = best.c[0] + 0.5 - p.x, dz = best.c[2] + 0.5 - p.z;
    const way = Math.abs(dy) > Math.hypot(dx, dz) ? (dy > 0 ? "above you" : "below you") : Math.abs(dx) > Math.abs(dz) ? (dx > 0 ? "to the east" : "to the west") : dz > 0 ? "to the north" : "to the south";
    this.sounds.ring(best.m, { pos: new THREE.Vector3(best.c[0], best.c[1], best.c[2]) });
    this.host.say(`The rock rings. ${MATTER[best.m].name} ${way}, ${Math.max(2, Math.round(best.d))} m.`);
  }

  // ---------------------------------------------------------------- putting ground back
  /** What the bag holds, less what blocks already laid but not yet paid for will take out of it: a slow save must not let anyone build with ground they do not have. */
  private have(id: string) { return this.unsaved.reduce((n, u) => n - (u.take?.find(([t]) => t === id)?.[1] ?? 0), this.host.count(id)); }
  private options() {
    const list = [...PLACEABLE].map(([id, e]) => ({ id, name: MATTER[e].name, n: this.have(id) })).filter((o) => o.n > 0);
    const lamps = Math.min(...LAMP_COST.map(([id, n]) => Math.floor(this.have(id) / n)));
    if (lamps > 0) list.push({ id: LAMP_ID, name: "Lamp", n: lamps });
    return list;
  }
  private choice() {
    const all = this.options();
    return all.find((o) => o.id === this.picked) ?? all.find((o) => o.id !== LAMP_ID) ?? all[0] ?? null;
  }
  cycle() {
    const all = this.options(), now = this.choice();
    if (!now) return this.host.say("Dig something out first. What you carry can be put back.");
    this.picked = all[(all.indexOf(all.find((o) => o.id === now.id)!) + 1) % all.length].id;
    this.showT = SHOWN;
  }
  /** Where the chosen block would go. While levelling that is the next gap; a lamp always goes where the miner looks. */
  private spot() { return this.level === null ? this.aimed?.before ?? null : this.choice()?.id === LAMP_ID ? this.hook : this.gap; }
  /** The button that puts ground back goes down, and one block with it, or is let go. */
  lay(on: boolean, p?: Body) {
    this.laying = on;
    this.layT = LAY_FIRST;
    this.denied = false;
    if (on && p) this.place(p);
    // whoever has just been told why not is not told again four times a second; while levelling the button waits for the next low place
    if (this.denied && this.level === null) this.laying = false;
  }
  /** Puts the chosen block where the player is looking. Looking at their own feet, they climb onto it. */
  place(p: Body, quiet = false): boolean {
    const deny = (why: string) => { if (!quiet) { this.denied = true; this.sounds.deny(); this.host.say(why); } return false; };
    if (!this.store) return false;
    const c = this.spot(), pick = this.choice();
    if (!pick) return deny("You carry nothing to put back.");
    const lamp = pick.id === LAMP_ID;
    if (!c) return deny(this.level === null || lamp ? "Look at the ground or a wall to put it there." : "Nothing ahead lies below the level.");
    const [i, j, l] = c, tall = this.host.tall();
    // what came out of here is not yet in the save, and may still go back
    if (this.waiting(c.join())) return false;
    // at the miner's own feet, with room overhead, a block is stepped up onto
    const raise = !lamp && within(c, p, tall) && p.x > i && p.x < i + 1 && p.z > l && p.z < l + 1 && j <= p.y + 0.6 && j + 1 > p.y && this.field.roof(p.x, p.y + 0.5, p.z, 4) >= j + 1 + tall;
    const why = lamp ? this.field.lampIssue(c) : this.field.placeIssue(c) ?? this.taken(c, raise ? null : p);
    if (why) return deny(why);
    const was = this.field.change(...c);
    if (lamp) this.field.hang(c); else if (!this.field.place(c, PLACEABLE.get(pick.id)!)) return false;
    // up onto it at once, whatever part of a block the grass came to: more than a stride, so nothing else would lift them
    if (raise) { this.feet = j + 1; this.shown = p.y; this.fall = 0; this.perch = false; }
    const m = lamp ? null : PLACEABLE.get(pick.id)!;
    this.sounds.laid(m);
    if (m) this.host.dust.burst(12, i + 0.5, j + 0.15, l + 0.5, 1.5, MATTER[m].color, 0.55, 0.2, { up: 0.5, grav: 4 });
    this.redraw(c);
    this.commit(c, was, { tier: 0, x: i + 0.5, z: l + 0.5, take: lamp ? LAMP_COST : [[pick.id, 1]] });
    return true;
  }
  /** The nearest lamp in reach, to take down. */
  lampNear(p: Body): Cell | null {
    let best: Cell | null = null, bd = 1.5;
    if (!this.lampMesh?.count) return null;
    for (const c of this.field.lamps()) { const d = Math.hypot(c[0] + 0.5 - p.x, c[1] + 0.5 - p.y - 1, c[2] + 0.5 - p.z); if (d < bd) { bd = d; best = c; } }
    return best;
  }
  /** The frame comes back; its wick is spent. */
  unhang(c: Cell) {
    if (!this.store || this.waiting(c.join()) || !this.field.unhang(c)) return;
    this.redraw(c);
    this.commit(c, LAMP, { tier: 0, x: c[0] + 0.5, z: c[2] + 0.5, give: { id: LAMP_COST[0][0], n: LAMP_COST[0][1], rubble: false } });
  }

  /** The way back up, for a hole with no stair: to where the player last stood on grass. */
  climb(p: Body, drowned = false) {
    if (!drowned && !this.under(p)) return false;
    const f = this.field, from = this.way ?? p;
    for (let r = 0; r < 24; r += 0.75) for (let n = 0; n < Math.max(1, Math.round(r * 4)); n++) {
      const a = n / Math.max(1, Math.round(r * 4)) * Math.PI * 2, at = this.host.clear(from.x + Math.cos(a) * r, from.z + Math.sin(a) * r);
      const b = f.bounds;
      if (!at || at.x < b.minX + 6 || at.x > b.maxX - 6 || at.z < b.minZ + 6 || at.z > b.maxZ - 6 || f.near(at.x, at.z, 1)) continue;
      p.x = at.x;
      p.z = at.z;
      p.y = f.height(at.x, at.z);
      this.feet = null;
      this.snug = false;
      return true;
    }
    return false;
  }

  /** A save knows where somebody was, not how deep: whoever left from under the river comes back beside it. */
  ashore(p: Body) { return this.active && !this.host.clear(p.x, p.z) && this.climb(p, true); }

  // ---------------------------------------------------------------- every frame
  update(p: Body, here: boolean, playing: boolean, aiming: boolean, t: number, dt: number) {
    if (!playing || !here) this.laying = false;
    if (!this.active || !here) { this.glow = 0; return; }
    if (this.laying && (this.layT -= dt) <= 0) {
      this.layT = LAY_EACH;
      // lamps are hung one press at a time, also when the last of the ground has just been laid
      if ((this.choice()?.id ?? LAMP_ID) !== LAMP_ID) this.place(p, true); else this.laying = false;
    }
    this.showT -= dt;
    this.panelT = this.aimed && !this.refused ? LINGER : this.panelT - dt;
    const under = this.under(p);
    if (!under && !this.field.near(p.x, p.z, 1)) this.way = { x: p.x, y: p.y, z: p.z };
    if (!under && !(this.signsAt && Math.hypot(this.signsAt.x - p.x, this.signsAt.z - p.z) < 8)) {
      this.signsAt = { x: p.x, z: p.z };
      const far = this.host.low ? 30 : 60;
      this.signs = this.loose.filter(({ at: [i, , l] }) => Math.hypot(i + 0.5 - p.x, l + 0.5 - p.z) < far && !this.field.touched(i, l) && !this.host.standing(i + 0.5, l + 0.5));
      this.view.strew(this.signs);
    }
    if ((this.hintT -= dt) <= 0) {
      this.hintT = 0.5;
      const by = (x: number, z: number) => Math.hypot(x - p.x, z - p.z) < 5;
      if (this.deep(p)) this.host.tip("under");
      else if (!under && (this.tops.some((o) => by(o.x, o.z)) || this.signs.some(({ at: [i, , l] }) => by(i, l)))) this.host.tip("vein");
    }
    const tight = this.cramped(p);
    this.snugT = tight === this.snug ? 0 : this.snugT + dt;
    if (this.snugT > (tight ? 0.12 : 0.4)) { this.snug = tight; this.snugT = 0; }
    this.view.update(p.x, p.y, p.z, this.host.low ? 1 : 2, this.host.low ? 48 : 96);
    // lit wherever the day does not reach, and at night in anything deeper than a step
    const night = this.host.night(), head: Cell = [Math.floor(p.x), Math.floor(p.y + 1), Math.floor(p.z)];
    const lit = !under ? 0 : this.field.sky(...head) ? Math.max(1 - this.field.daylit(...head), ease(this.field.height(p.x, p.z) - p.y, 0.8, 2) * night) : 1;
    this.glow += (lit - this.glow) * (1 - Math.exp(-dt * 5));
    this.view.lamp.value.set(p.x, p.y + 1.7, p.z, this.glow * (0.94 + Math.sin(t * 9) * 0.03 + Math.sin(t * 23) * 0.02));
    this.view.day.value = 1 - night;
    this.view.warm.value.lerpVectors(LAMPLIGHT, LAMPLIGHT_NIGHT, this.host.low ? 0 : ease(night, 0.5, 1));
    this.dark.visible = under;
    if (under) {
      let low = Infinity;
      for (let n = 0; n < 8; n++) low = Math.min(low, this.field.height(p.x + Math.cos(n * Math.PI / 4) * 30, p.z + Math.sin(n * Math.PI / 4) * 30));
      this.dark.position.set(p.x, Math.min(low - 1, p.y + 30), p.z);
    }
    if (this.level !== null && Math.abs(this.stance(p) - this.level) > LEVEL_FAR) this.level = null;
    const work = playing && aiming, gap = work && (this.laying || this.showT > 0 || this.level !== null) ? this.spot() : null, what = gap && this.choice();
    this.ghost.visible = !!what && !this.field.lampIssue(gap!);
    if (this.ghost.visible) {
      this.ghost.position.set(gap![0] + 0.5, gap![1] + 0.5, gap![2] + 0.5);
      this.ghost.material.color.setHex(what!.id === LAMP_ID ? 0xffb050 : MATTER[PLACEABLE.get(what!.id)!].color).lerp(PALE, 0.35);
    }
    this.plane.visible = work && this.level !== null;
    if (this.plane.visible) this.plane.position.set(Math.floor(p.x), this.level! + 0.03, Math.floor(p.z));
    const a = work ? this.aimed : null, ok = !!a && !this.refusal(a.cell);
    this.outline.visible = !!a;
    this.crack.visible = false;
    if (!a) return;
    this.light(a);
    this.outline.material.color.setHex(ok ? 0xffc890 : 0xe5442c);
    if (!ok || this.wear?.key !== a.cell.join()) return;
    const m = this.field.matter(...a.cell);
    if (!m) return;
    if (!this.cracks.length) this.cracks = crackTextures();
    const done = this.wear.hits / MATTER[m].hits;
    const map = this.cracks[Math.min(2, Math.floor(done * 3))];
    if (this.crack.material.map !== map) { this.crack.material.map = map; this.crack.material.needsUpdate = true; }
    this.crack.visible = true;
  }
  /** Lays the light along the open sides of the block aimed at, and the cracks on the side the eye meets. */
  private light(a: Aim) {
    const key = a.cell.join() + "|" + a.before?.join();
    if (key === this.lit) return;
    this.lit = key;
    const sides = sidesOf(this.field, a.cell), glow = this.outline.geometry.getAttribute("position"), cracks = this.crack.geometry.getAttribute("position"), { n } = this.face(a);
    sides.forEach(({ at }, k) => at.forEach((c, m) => glow.setXYZ(k * 4 + m, ...c)));
    (sides.find(({ n: way }) => way.every((d, k) => d === n[k])) ?? sides[0])?.at.forEach((c, k) => cracks.setXYZ(k, ...c));
    this.outline.geometry.setDrawRange(0, sides.length * 6);
    glow.needsUpdate = cracks.needsUpdate = true;
  }
  hud(p: Body, tool: boolean): DigHud | null {
    if (!this.active) return null;
    const under = this.under(p), c = this.choice();
    // on ground that is not to be dug the panel would only stand where the build button belongs
    const work = this.laying || (this.panelT > 0 || this.aimed && !this.refused) && (tool || c);
    if (!under && this.level === null && !work) return null;
    const depth = under ? Math.max(1, Math.round(this.field.height(p.x, p.z) - p.y)) : null;
    return { depth, layer: depth === null ? "" : LAYERS[layerAt(depth)].name, choice: c, choices: this.options().length, canClimb: under, level: this.level !== null };
  }

  private syncLamps() {
    const cells = this.field.lamps();
    if (this.lampMesh) this.lampMesh.count = 0;
    if (!cells.length || !this.lampGeo) return;
    if (!this.lampMesh || this.lampMesh.instanceMatrix.count < cells.length) {
      this.lampMesh?.removeFromParent();
      this.lampMesh?.dispose();
      this.lampMesh = new THREE.InstancedMesh(this.lampGeo, new THREE.MeshBasicMaterial({ vertexColors: true }), cells.length + 32);
      this.lampMesh.name = "dig-lamps";
      this.lampMesh.frustumCulled = false;
      this.view.group.add(this.lampMesh);
    }
    const m = new THREE.Matrix4();
    // on the ground where there is some, otherwise hung in the middle of the block
    cells.forEach(([i, j, l], n) => this.lampMesh!.setMatrixAt(n, m.makeTranslation(i + 0.5, this.field.solid(i, j - 1, l) ? j + 0.02 : j + 0.35, l + 0.5)));
    this.lampMesh.count = cells.length;
    this.lampMesh.instanceMatrix.needsUpdate = true;
  }

  /** Nothing much grows over a vein that has reached the turf: the bare patch is what a prospector looks for. */
  private barren = new Set<string>();
  /** Ground that was open is whole again: all that grew comes back, but for what stands where ground is open still. */
  private regrow() {
    for (const u of this.undo.splice(0).reverse()) u();
    this.clearPlants();
  }
  /** Has the turf of this square metre been dug out, or built over? */
  private turned(i: number, l: number) {
    const f = this.field, j = Math.floor(f.height(i + 0.5, l + 0.5) - 0.5);
    return f.touched(i, l) && (f.change(i, j, l) !== undefined || f.change(i, j + 1, l) !== undefined);
  }
  /** Does nothing grow at this spot? The turf is gone, or it is the worn edge of a hole, or a vein lies under it. */
  bare(x: number, z: number) {
    if (this.barren.has(Math.floor(x) + "," + Math.floor(z)) && !this.host.standing(x, z)) return true;
    for (let i = Math.floor(x - VERGE); i <= x + VERGE; i++) for (let l = Math.floor(z - VERGE); l <= z + VERGE; l++)
      if (this.turned(i, l) && Math.hypot(Math.max(i - x, 0, x - i - 1), Math.max(l - z, 0, z - l - 1)) < VERGE) return true;
    return false;
  }
  /** Grass, ferns and flowers go with the turf they grew on. */
  private clearPlants(only?: Cell) {
    if (only) this.host.turf(only);
    const f = this.field;
    if (!this.plants) {
      this.plants = [];
      this.host.root.traverse((o) => {
        const m = o as THREE.InstancedMesh, own = m.userData.plants as Plants | undefined;
        if (!m.isMesh || !(own || (m.isInstancedMesh ? m.boundingBox : /^(leaf|flat)$/.test(m.name))) || m.name.startsWith("dug")) return;
        const batch = (o as THREE.BatchedMesh).isBatchedMesh; // its shapes lie at the origin: no box of theirs says where the plants stand
        if (!batch && !m.isInstancedMesh && !m.geometry.boundingBox) m.geometry.computeBoundingBox();
        const p = m.geometry.getAttribute("position"), blades = m.isInstancedMesh && m.geometry.userData.grassBlades;
        let reach = 0;
        if (blades) for (let k = 0; k < p.count; k++) reach = Math.max(reach, Math.hypot(p.getX(k), p.getZ(k)));
        this.plants!.push({ mesh: m, box: batch ? undefined : (m.isInstancedMesh ? m.boundingBox : m.geometry.boundingBox)?.clone(), own, reach });
      });
    }
    const gone = (x: number, y: number, z: number) => {
      const i = Math.floor(x), l = Math.floor(z);
      if (only ? i !== only[0] || l !== only[2] : !f.touched(i, l) && !this.barren.has(i + "," + l)) return false;
      const h = f.height(x, z);
      // what is rooted there stays: a tree beside a bare patch keeps its foot
      if (!only && y > h - 1.5 && y < h + 1.9 && this.barren.has(i + "," + l) && !this.host.standing(x, z)) return true;
      return y > h - 1.5 && y < h + 1.9 && this.turned(i, l);
    };
    /** The blades of a tuft stand up to `wide` metres from its root: the share of that it keeps when none may hang over a hole. */
    const room = (x: number, z: number, wide: number) => {
      let left = wide;
      const r = wide + VERGE, [i0, i1, l0, l1] = only ? [only[0], only[0], only[2], only[2]] : [Math.floor(x - r), x + r, Math.floor(z - r), z + r];
      for (let i = i0; i <= i1; i++) for (let l = l0; l <= l1; l++) {
        const d = Math.hypot(Math.max(i - x, 0, x - i - 1), Math.max(l - z, 0, z - l - 1)) - VERGE;
        if (d < left && this.turned(i, l)) left = d;
      }
      return left < wide * 0.25 ? 0 : left / wide;
    };
    const cols = only ? null : [...f.cells().map(([k]) => f.cellOf(k)), ...[...this.barren].map((k): Cell => { const [i, l] = k.split(",").map(Number); return [i, 0, l]; })];
    if (cols && !cols.length) return;
    for (const { mesh, box, own, reach } of this.plants) {
      const hit = (c: Cell) => !box || c[0] + 1 > box.min.x && c[0] < box.max.x && c[2] + 1 > box.min.z && c[2] < box.max.z;
      if (only ? !hit(only) : !cols!.some(hit)) continue;
      if (own) {
        const back = own.pluck((x, z) => gone(x, f.height(x, z), z));
        if (back) this.undo.push(back);
        continue;
      }
      const inst = mesh as THREE.InstancedMesh;
      if (inst.isInstancedMesh) {
        const a = inst.instanceMatrix, was: [number, number[]][] = [];
        for (let n = 0; n < a.count; n++) {
          const o = n * 16, m = a.array, x = m[o + 12], z = m[o + 14];
          if (!m[o + 5]) continue;
          // a tuft of grass beside a hole draws in; everything else goes when its root does
          const keep = gone(x, m[o + 13], z) ? 0 : reach ? room(x, z, reach * Math.hypot(m[o], m[o + 1], m[o + 2])) : 1;
          if (keep === 1) continue;
          was.push([o, Array.from(m.slice(o, o + 12))]);
          for (let q = 0; q < 12; q++) if (!keep || q < 4 || q > 7) m[o + q] *= keep;
        }
        if (!was.length) continue;
        a.needsUpdate = true;
        this.undo.push(() => { for (const [o, v] of was) a.array.set(v, o); a.needsUpdate = true; });
        continue;
      }
      const g = mesh.geometry, pos = g.getAttribute("position") as THREE.BufferAttribute, ix = g.index, count = ix?.count ?? pos.count;
      const at = (k: number) => (ix ? ix.getX(k) : k), was: [number, number[]][] = [];
      for (let k = 0; k < count; k += 3) {
        const a = at(k), b = at(k + 1), c = at(k + 2);
        const x = (pos.getX(a) + pos.getX(b) + pos.getX(c)) / 3, z = (pos.getZ(a) + pos.getZ(b) + pos.getZ(c)) / 3;
        if (a === b || (only && (x < only[0] || x >= only[0] + 1 || z < only[2] || z >= only[2] + 1))) continue;
        if (!gone(x, (pos.getY(a) + pos.getY(b) + pos.getY(c)) / 3, z)) continue;
        if (ix) { was.push([k, [a, b, c]]); ix.setX(k + 1, a); ix.setX(k + 2, a); }
        else {
          was.push([k, [pos.getX(b), pos.getY(b), pos.getZ(b), pos.getX(c), pos.getY(c), pos.getZ(c)]]);
          for (const v of [b, c]) pos.setXYZ(v, pos.getX(a), pos.getY(a), pos.getZ(a));
        }
      }
      if (!was.length) continue;
      const changed = ix ?? pos;
      changed.needsUpdate = true;
      this.undo.push(() => {
        for (const [k, v] of was) {
          if (ix) { ix.setX(k + 1, v[1]); ix.setX(k + 2, v[2]); }
          else { pos.setXYZ(k + 1, v[0], v[1], v[2]); pos.setXYZ(k + 2, v[3], v[4], v[5]); }
        }
        changed.needsUpdate = true;
      });
    }
  }
}
