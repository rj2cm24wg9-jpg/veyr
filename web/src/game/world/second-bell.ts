import * as THREE from "three";
import { mergeGeometries } from "three/examples/jsm/utils/BufferGeometryUtils.js";
import { merge, place, tint } from "../engine/kit";
import { loadModel } from "../engine/models";
import { BEATS, COPPER, DIGGING, FIRST_TOLL, HUSH, LID, QUIET, WIFE, WORDS, heard, type LitStep, bowlLaid, tolls, type Beat } from "../data/second-bell";
import { Frame, put, type Ctx } from "./props";
import type { VillageHouse } from "./village-kit";

const ROPE = 0xa88f62, WOOD = 0x6b5138, DARK = 0x3d3128, CLAY = 0x9a6d4a, CLOTH = 0xb9a98c, CHALK = 0xf2ebdc, EARTH = 0x54452f, MOSS = 0x5b6636;

const cyl = (r0: number, r1: number, h: number, n = 7) => new THREE.CylinderGeometry(r0, r1, h, n);
/** a shallow turned bowl, open upward, with warm broth in it: big enough to count from across the yard on a phone */
function bowl(r = 0.15) {
  const g = new THREE.LatheGeometry([[0.05, 0], [0.09, 0.01], [r, 0.08], [r * 0.9, 0.08], [0.05, 0.025], [0, 0.022]].map(([x, y]) => new THREE.Vector2(x, y)), 12);
  return tint(g, (x, y, z) => new THREE.Color(Math.hypot(x, z) < r * 0.88 && y > 0.02 && y < 0.079 ? 0xd99a45 : CLAY)).scale(1.4, 1.5, 1.4);
}
/** the two bowls stand side by side as the yard sees them: this far either side of the table's middle */
const APART = 0.23;
/** An open child's hand about 0.3 m high, facing +z: the shape the Warden's chalk stones use, so the two agree. */
export function chalkHand(k = 1): THREE.BufferGeometry[] {
  const out: THREE.BufferGeometry[] = [new THREE.CircleGeometry(0.075 * k, 9)];
  for (const [lean, len] of [[0.42, 0.12], [0.13, 0.155], [-0.14, 0.145], [-0.42, 0.105]]) out.push(new THREE.PlaneGeometry(0.034 * k, len * k).translate(0, (0.065 + len / 2) * k, 0).rotateZ(lean));
  out.push(new THREE.PlaneGeometry(0.037 * k, 0.1 * k).translate(0, 0.1 * k, 0).rotateZ(1.25));
  return out.map((g) => tint(g, CHALK));
}

/** The still pieces, laid into the village's own batches: they add no draw call. Returns where the moving ones go. */
export function secondBellSet(ctx: Ctx, house: VillageHouse, bellX: number, bellZ: number) {
  const f = new Frame(house.frame.x, ctx.h(WIFE.x, WIFE.z), house.frame.z, house.frame.rot);
  const flat = (g: THREE.BufferGeometry, x: number, y: number, z: number, c: number, rx = 0, ry = 0, rz = 0) => put(ctx, "flat", g, f, x, y, z, rx, ry, rz, c);
  // her table, a cloth, one bowl that stays, two spoons; her stool is the one pushed in, his stands ready
  const tx = -1.6, tz = 4.2, top = 0.76;
  put(ctx, "planks", new THREE.BoxGeometry(1.25, 0.06, 0.7), f, tx, top, tz, 0, 0, 0, 0xc0a07a);
  for (const sx of [-0.52, 0.52]) for (const sz of [-0.26, 0.26]) flat(cyl(0.035, 0.045, top, 6), tx + sx, top / 2, tz + sz, WOOD);
  flat(new THREE.BoxGeometry(1.1, 0.05, 0.05), tx, 0.3, tz, WOOD);
  flat(new THREE.BoxGeometry(0.5, 0.012, 0.74), tx, top + 0.036, tz, CLOTH);
  put(ctx, "flat", bowl(), f, tx - APART, top + 0.04, tz - 0.04);
  for (const x of [-APART, APART]) flat(new THREE.BoxGeometry(0.2, 0.015, 0.035), tx + x, top + 0.05, tz + 0.25, 0x8a6a48);
  flat(cyl(0.06, 0.075, 0.17, 8), tx - 0.54, top + 0.12, tz - 0.24, 0x7d5b41);
  flat(cyl(0.18, 0.17, 0.05, 10), tx + 0.02, 0.45, tz + 0.72, WOOD);
  for (const a of [0.4, 2.5, 4.6]) flat(cyl(0.022, 0.03, 0.44, 5), tx + 0.02 + Math.cos(a) * 0.12, 0.22, tz + 0.72 + Math.sin(a) * 0.12, WOOD);
  ctx.col.box(f.at(tx, 0, tz).x, f.at(tx, 0, tz).z, 1.25, 0.7, house.frame.rot);
  // the cut length of rope, dropped in loops under the bell
  const g = new Frame(bellX, ctx.h(bellX, bellZ), bellZ, 0.2);
  put(ctx, "flat", new THREE.TorusGeometry(0.34, 0.035, 5, 18), g, 0.25, 0.05, 0.3, Math.PI / 2, 0, 0, ROPE);
  put(ctx, "flat", new THREE.TorusGeometry(0.27, 0.035, 5, 16, 5), g, 0.33, 0.1, 0.24, Math.PI / 2, 0, 0.6, ROPE);
  put(ctx, "flat", cyl(0.035, 0.035, 0.9, 5), g, -0.38, 0.05, 0.55, Math.PI / 2, 0, 1.1, ROPE);
  // where the wheels let the lid fall: turned earth, a few stones, the two ruts running through it
  const h = new Frame(LID.x, ctx.h(LID.x, LID.z), LID.z, -1.1);
  put(ctx, "flat", new THREE.SphereGeometry(0.55, 10, 4, 0, Math.PI * 2, 0, Math.PI / 2).scale(1, 0.22, 0.8), h, 0, -0.01, 0, 0, 0, 0, EARTH);
  for (const [x, z, r] of [[-0.5, 0.2, 0.17], [0.48, -0.22, 0.13], [0.3, 0.42, 0.09]]) put(ctx, "flat", new THREE.DodecahedronGeometry(r, 0), h, x, r * 0.5, z, x, z * 3, 0, 0x77716a);
  for (const x of [-0.09, 0.09]) put(ctx, "flat", new THREE.BoxGeometry(0.04, 0.014, 2.6), h, x, 0.03, -0.9, 0, 0, 0, 0x2b2117);
  return { stool: f.at(tx + 0.02, 0.49, tz + 0.72), bowl: f.at(tx + APART, top + 0.04, tz - 0.04), print: house.frame.at(0, 2.02, 2.4), face: house.frame.rot };
}
export type SecondBellSet = ReturnType<typeof secondBellSet>;

/** The old digging: a low timbered mouth in a slumped bank, and in front of it the flat stone laid for two. Mouth faces +z. */
function digging(): THREE.BufferGeometry {
  const parts: THREE.BufferGeometry[] = [];
  const add = (g: THREE.BufferGeometry, c: number, x: number, y: number, z: number, rx = 0, ry = 0, rz = 0, sx = 1, sy = sx, sz = sx) => {
    if (!g.getAttribute("color")) tint(g, c);
    place(g, x, y, z, rx, ry, rz, sx, sy, sz);
    parts.push(g);
  };
  // the bank: a rough half-dome, earth below and moss above, open at the front
  const dome = new THREE.SphereGeometry(1, 16, 8, 0, Math.PI * 2, 0, Math.PI / 2);
  const p = dome.getAttribute("position");
  for (let i = 0; i < p.count; i++) {
    const x = p.getX(i), y = p.getY(i), z = p.getZ(i), a = Math.atan2(z, x);
    const k = 1 + 0.09 * Math.sin(a * 3 + 0.7) + 0.06 * Math.sin(a * 5 + y * 6);
    p.setXYZ(i, x * k, y * (0.92 + 0.12 * Math.sin(a * 2)), Math.min(z * k, 0.62));
  }
  dome.computeVertexNormals();
  const earth = new THREE.Color(EARTH), moss = new THREE.Color(MOSS), wet = new THREE.Color(0x2f271d);
  tint(dome, (x, y, z, _nx, ny) => earth.clone().lerp(moss, Math.max(0, Math.min(1, ny * 1.5 - 0.25 + 0.25 * Math.sin(x * 9 + z * 7)))).lerp(wet, z > 0.58 ? 0.35 : 0.1 * (1 - y)));
  add(dome, 0, 0, -0.1, -0.7, 0, 0, 0, 2.3, 1.95, 1.9);
  // the mouth: dark, propped, one prop leaning
  add(new THREE.PlaneGeometry(1.15, 1.2), 0x0d0a08, 0, 0.6, 0.5);
  for (const [x, r] of [[-0.66, 0.03], [0.64, -0.12]]) add(new THREE.BoxGeometry(0.17, 1.4, 0.2), WOOD, x, 0.66, 0.56, 0, 0, r);
  add(new THREE.BoxGeometry(1.75, 0.2, 0.24), WOOD, 0.02, 1.34, 0.58, 0, 0, -0.06);
  add(new THREE.BoxGeometry(1.3, 0.12, 0.06), DARK, 0.1, 0.42, 0.66, 0.1, 0, 0.5);
  const stones: [number, number, number, number][] = [[-1.25, 0.12, 0.8, 0.3], [1.3, 0.14, 0.75, 0.36], [1.05, 0.08, 1.15, 0.2], [-1.0, 0.06, 1.25, 0.18], [-0.35, 0.07, 0.78, 0.17]];
  stones.forEach(([x, y, z, s], i) => add(new THREE.DodecahedronGeometry(s, 0), [0x77716a, 0x69645d, 0x837b70][i % 3], x, y, z, i, i * 2, 0, 1, 0.75, 1));
  // the flat stone, a cloth over it, two cups, a heel of bread, a cold lamp
  add(cyl(0.62, 0.7, 0.36, 8), 0x7d766b, 0, 0.16, 1.95, 0, 0.3, 0.02);
  add(new THREE.BoxGeometry(0.74, 0.014, 0.56), CLOTH, 0, 0.352, 1.95, 0, 0.35, 0.02);
  for (const [x, z] of [[-0.24, 1.82], [0.2, 2.12]]) {
    add(cyl(0.062, 0.05, 0.12, 9), CLAY, x, 0.42, z);
    add(cyl(0.05, 0.05, 0.004, 9), 0x2a1c12, x, 0.482, z);
  }
  add(new THREE.SphereGeometry(0.11, 8, 5, 0, Math.PI * 2, 0, Math.PI / 2), 0xa8793f, 0.07, 0.355, 1.86, 0, 0.6, 0, 1.2, 0.8, 0.9);
  add(cyl(0.05, 0.07, 0.06, 8), 0x4a4742, 0.38, 0.39, 1.84);
  add(cyl(0.045, 0.045, 0.12, 8), 0x8b7a4e, 0.38, 0.48, 1.84);
  add(cyl(0.02, 0.055, 0.05, 8), 0x4a4742, 0.38, 0.565, 1.84);
  // two logs to sit on, facing each other
  for (const [x, r] of [[-1.05, 0.2], [1.08, -0.15]]) add(cyl(0.17, 0.19, 0.75, 8), 0x5f4a35, x, 0.17, 1.95, Math.PI / 2, 0, r);
  // toy wheel marks: two thin ruts with sleeper ticks, running away from the stone
  for (const s of [-0.09, 0.09]) add(new THREE.BoxGeometry(0.035, 0.012, 2.1), 0x33291d, 0.75 + s, 0.03, 3.1, 0, 0.3, 0);
  for (let i = 0; i < 8; i++) add(new THREE.BoxGeometry(0.15, 0.01, 0.025), 0x3b3022, 0.75 + (i - 3.5) * 0.077, 0.028, 3.1 + (i - 3.5) * 0.25, 0, 0.3, 0);
  // one red toy wheel, come off
  add(new THREE.TorusGeometry(0.075, 0.022, 6, 14), 0x9a2f2a, 0.5, 0.05, 2.75, Math.PI / 2 - 0.25, 0, 0);
  add(new THREE.BoxGeometry(0.14, 0.018, 0.02), 0xb5893a, 0.5, 0.05, 2.75, -0.25, 0.5, 0);
  return merge(parts);
}

/** Amber light standing on the slipped bank, thinning upward, with motes going up it: a glow to walk to, not a post. */
function beacon(): THREE.Mesh {
  const paint = (from: THREE.BufferGeometry, alpha: (y: number) => number) => {
    const g = from.index ? from.toNonIndexed() : from, p = g.getAttribute("position"), c = new Float32Array(p.count * 4);
    for (let i = 0; i < p.count; i++) c.set([1, 0.62, 0.22, alpha(p.getY(i))], i * 4);
    g.deleteAttribute("uv");
    g.deleteAttribute("normal");
    return g.setAttribute("color", new THREE.BufferAttribute(c, 4));
  };
  // two shafts one inside the other, so the middle is brighter than the edge
  const parts = [[0.14, 0.4, 0.3], [0.45, 1, 0.16]].map(([top, foot, a]) =>
    paint(new THREE.CylinderGeometry(top, foot, 8, 14, 8, true).translate(0, 4, 0), (y) => a * Math.max(0, 1 - y / 8)));
  for (let i = 0; i < 26; i++) {
    const a = i * 2.4, y = 0.3 + ((i * 0.83) % 5.5), r = 0.3 + (i % 4) * 0.2;
    parts.push(paint(new THREE.OctahedronGeometry(0.035 + (i % 3) * 0.012).translate(Math.cos(a) * r, y, Math.sin(a) * r), () => 0.95));
  }
  const m = new THREE.Mesh(mergeGeometries(parts), new THREE.MeshBasicMaterial({ vertexColors: true, transparent: true, depthWrite: false, fog: false, blending: THREE.AdditiveBlending }));
  m.name = "second-bell-beacon";
  m.onBeforeRender = () => {
    m.rotation.y = performance.now() / 2600;
    m.updateMatrixWorld();
  };
  return m;
}

type Deps = {
  root: THREE.Object3D;
  bell: THREE.Object3D;
  at: SecondBellSet;
  material: THREE.Material;
  ground: (x: number, z: number) => number;
  solid: (x: number, z: number, r: number, on: () => boolean) => void;
  /** the bell swings and sounds, at a loudness 0 to 1 */
  toll: (loud: number) => void;
  /** one knock, or a pick heard far off, from a place */
  knock: (at: { x: number; y: number; z: number }, id: string, soft: boolean) => void;
  dust: (n: number, x: number, y: number, z: number, speed: number, size: number) => void;
  ripple: (x: number, y: number, z: number, r: number) => void;
  shake: (k: number) => void;
  say: (text: string) => void;
  /** her gesture as she lifts the bowl */
  lift: (on: boolean) => void;
  lived: (b: Beat) => boolean;
  live: (b: Beat) => void;
};
export type Around = { who: string; zone: string; x: number; z: number; camX: number; camZ: number; hour: number; playing: boolean; cookie: boolean };

const NEAR_BELL = 28;
/** seconds after the rock gives way: past the loot message, evenly spaced */
const KNOCKS = [1.7, 2.7, 3.7] as const;
const SLIP = 5.6;
/** seconds standing in the ruts before the lid turns up, and how long it is held up to be seen */
const SEARCH = 1.6, HELD = 3.5;
const RING = 48;

export class SecondBell {
  private bowl: THREE.Mesh;
  private hand: THREE.Mesh;
  private dig: THREE.Mesh;
  private lead = beacon();
  /** the lid: in the ruts, then over the finder's head, then on his stool */
  private lid = new THREE.Group();
  private heapY: number;
  private sought = 0;
  private edged = 0;
  private lit: LitStep | "" = "";
  private searching = false;
  /** where to stand, and a gold arc round it that fills as the spoil is turned over */
  private circle = new THREE.Group();
  private fill!: THREE.BufferGeometry;
  private held = 0;
  private who = "";
  private hour = -1;
  private since = Infinity;
  private near = 0;
  private laid = true;
  private knocking = -1;
  private from = { x: 0, z: 0 };
  private digY: number;
  constructor(private d: Deps) {
    const mesh = (g: THREE.BufferGeometry, name: string) => {
      const m = new THREE.Mesh(g, d.material);
      m.name = "second-bell-" + name;
      return m;
    };
    const frayed = [cyl(0.032, 0.032, 0.5, 6).translate(0, -0.25, 0), ...[0, 1, 2, 3].map((i) => cyl(0.012, 0.004, 0.16, 4).translate(0, -0.07, 0).rotateX(0.35).rotateY(i * 1.6).translate(0, -0.49, 0))];
    // the rope's end is folded into the bell's own mesh, so it swings with it and costs no draw call
    const bell = d.bell.children[0] as THREE.Mesh<THREE.BufferGeometry, THREE.MeshPhongMaterial>;
    bell.updateMatrix();
    const inBell = bell.matrix.clone().invert(), old = bell.geometry;
    const rope = merge(frayed.map((g) => tint(g, ROPE))).translate(0, -0.62, 0).applyMatrix4(inBell);
    bell.geometry = merge([tint(old.clone(), bell.material.color.clone()), rope]);
    bell.geometry.userData = old.userData;
    bell.material.color.set(0xffffff);
    bell.material.vertexColors = true;
    old.dispose();
    this.bowl = mesh(merge([bowl()]), "bowl");
    this.bowl.position.copy(d.at.bowl);
    this.bowl.castShadow = true;
    this.hand = mesh(merge(chalkHand(1.15)), "hand");
    this.hand.position.copy(d.at.print);
    this.hand.rotation.y = d.at.face;
    this.dig = mesh(digging(), "digging");
    this.digY = d.ground(DIGGING.x, DIGGING.z);
    this.dig.position.set(DIGGING.x, this.digY, DIGGING.z);
    this.dig.rotation.y = DIGGING.face;
    this.dig.castShadow = this.dig.receiveShadow = true;
    this.heapY = d.ground(LID.x, LID.z);
    this.circle.name = "second-bell-ring";
    this.circle.visible = false;
    for (const [opacity, inner] of [[0.3, 1.5], [0.95, 1.38]]) {
      const g = new THREE.RingGeometry(inner, 1.62, RING, 1), at = g.attributes.position;
      // laid on the ground it covers, so a slope never swallows half of it
      for (let i = 0; i < at.count; i++) {
        const x = at.getX(i), z = -at.getY(i);
        at.setXYZ(i, x, d.ground(LID.x + x, LID.z + z) - this.heapY + 0.07, z);
      }
      this.circle.add(new THREE.Mesh(g, new THREE.MeshBasicMaterial({ color: 0xffc14d, transparent: true, opacity, depthWrite: false, fog: false, side: THREE.DoubleSide })));
      this.fill = g;
    }
    this.circle.position.set(LID.x, this.heapY, LID.z);
    this.lid.name = "second-bell-lid";
    this.lid.visible = false;
    void loadModel("/models/over_prop_tinlid_a.glb").then((g) => this.lid.add(g.scene.clone(true))).catch(() => {});
    d.root.add(this.bowl, this.hand, this.dig, this.lead, this.lid, this.circle);
    this.hand.visible = this.dig.visible = this.lead.visible = false;
    const s = Math.sin(DIGGING.face), c = Math.cos(DIGGING.face);
    const spot = (lx: number, lz: number) => [DIGGING.x + lx * c + lz * s, DIGGING.z - lx * s + lz * c] as const;
    const open = () => d.lived("knocks");
    d.solid(...spot(0, -0.9), 1.75, open);
    d.solid(...spot(0, 1.95), 0.62, open);
    this.stone = spot(0, 1.95);
  }
  /** where the laid stone is */
  readonly stone: readonly [number, number];

  /** Rock gave way at a place, by this player or by one beside them. The first time, something answers. */
  struck(x: number, z: number) {
    if (this.knocking >= 0 || this.d.lived("knocks")) return;
    this.knocking = 0;
    this.from = { x, z };
  }

  private ring(a: Around) {
    this.since = 0;
    const b = this.d.bell.position, far = Math.hypot(a.x - b.x, a.z - b.z);
    this.d.toll(Math.max(0, 1 - far / 110) ** 1.5);
    if (far < NEAR_BELL) {
      if (a.playing) {
        this.d.say(WORDS.toll);
        this.d.live("bell");
      }
      this.pulse = 0;
    }
  }
  private pulse = -1;

  update(dt: number, a: Around) {
    const { d } = this;
    if (a.who !== this.who) {
      this.who = a.who;
      this.edged = 0;
      document.body.dataset.bellLight = this.lit = ""; // nor the last one's light
      heard.edge = heard.pick = false; // another character's, until the screen says again
      this.since = Infinity;
      this.near = 0;
      this.pulse = this.knocking = this.hour = -1;
      this.sought = this.held = 0;
      this.searching = false;
    }
    const b = d.bell.position;
    const here = a.zone === "over";
    const seen = (x: number, z: number, r: number) => here && Math.hypot(a.camX - x, a.camZ - z) < r;
    const was = this.since;
    this.since += dt;

    // the toll: by the world's clock, and once soon after a new character comes to stand by it
    const pending = !d.lived("bell");
    const byBell = here && Math.hypot(a.x - b.x, a.z - b.z) < NEAR_BELL;
    if (pending && byBell && a.playing) this.near += dt;
    const due = this.hour >= 0 && tolls(this.hour, a.hour);
    this.hour = a.hour;
    if (here && (due ? this.since > HUSH : pending && byBell && a.playing && this.near > FIRST_TOLL && this.since > 20)) this.ring(a);

    // no hand is on it: dust jumps off the bell and out of the ground below, three times
    if (this.pulse >= 0) {
      const p0 = this.pulse;
      this.pulse += dt;
      for (const t of [0.05, 0.95, 1.85]) if (p0 < t && this.pulse >= t) {
        const g = d.ground(b.x, b.z);
        d.dust(9, b.x, b.y - 0.6, b.z, 1.1, 0.16);
        d.dust(14, b.x, g + 0.1, b.z, 2.2, 0.26);
        d.ripple(b.x, g, b.z, 3.4);
      }
      if (this.pulse > 2) this.pulse = -1;
    }
    // picks, far down, and then not
    if (here && was < QUIET) [3.4, 4.3, 5.2, 6.1].forEach((t, i) => {
      if (was < t && this.since >= t) d.knock({ x: d.at.bowl.x, y: -8, z: d.at.bowl.z }, "pick" + i, true);
    });

    // her second bowl
    const laid = bowlLaid(a.hour, this.since, pending);
    if (!pending && was < QUIET && this.since >= QUIET && seen(d.at.bowl.x, d.at.bowl.z, 30)) {
      d.lift(true);
      if (a.playing) d.say(WORDS.quiet);
    }
    if (was < QUIET + 1.6 && this.since >= QUIET + 1.6) d.lift(false);
    this.laid = laid || this.since < QUIET + 0.7;

    // three knocks, then the bank slips
    if (this.knocking >= 0) {
      const k0 = this.knocking;
      this.knocking += dt;
      const { x, z } = this.from;
      KNOCKS.forEach((t, i) => {
        if (k0 >= t || this.knocking < t) return;
        if (here) {
          const g = d.ground(x, z);
          d.knock({ x, y: g - 2, z }, `${a.who}:${i}`, false);
          d.dust(16, x, g + 0.1, z, 2.4, 0.24);
          d.ripple(x, g, z, 2.6 + i * 0.5);
          d.shake(0.16);
        }
        if (i === 0) d.say(WORDS.knocks);
      });
      if (this.knocking >= SLIP) {
        this.knocking = -1;
        d.live("knocks");
        d.say(WORDS.bank);
        if (here) d.dust(40, DIGGING.x, this.digY + 0.9, DIGGING.z, 3.2, 0.5);
      }
    }

    this.bowl.visible = this.laid && seen(d.at.bowl.x, d.at.bowl.z, 32);
    this.hand.visible = a.cookie && seen(d.at.print.x, d.at.print.z, 45);
    this.dig.visible = d.lived("knocks") && seen(DIGGING.x, DIGGING.z, 90);
    // Tanic's lead, noted a few seconds after the talk so it does not talk over what was just learned
    if (heard.edge && a.playing && !d.lived("edge") && (this.edged += dt) > 4) {
      d.live("edge");
      if (!d.lived("knocks")) d.say("Remembered · Journal");
    }
    this.tin(dt, a, here, seen);
  }

  /** The missing tin: its lid is searched for in the ruts, carried up where it can be seen, and taken home. */
  private tin(dt: number, a: Around, here: boolean, seen: (x: number, z: number, r: number) => boolean) {
    const { d } = this;
    const near = (p: { x: number; z: number }, r: number) => here && a.playing && Math.hypot(a.x - p.x, a.z - p.z) < r;
    if (d.lived("lunch") && !d.lived("lid")) {
      // no button: stand in the ring and the search goes on. A dodge or a blow that carries you out costs nothing:
      // what has been turned over stays turned over
      if (!near(LID, 1.6)) {
        if (this.searching && here && a.playing && this.sought < SEARCH) d.say(WORDS.keep);
        if (a.playing) this.searching = false;
      } else {
        const was = this.sought;
        this.sought += dt;
        if (!this.searching) d.say(WORDS.search);
        this.searching = true;
        if (Math.floor(was / 0.4) !== Math.floor(this.sought / 0.4)) d.dust(10, LID.x, this.heapY + 0.1, LID.z, 1.2, 0.18);
        if (this.sought >= SEARCH) {
          d.live("lid");
          d.say(WORDS.found);
          this.held = HELD;
        }
      }
    }
    if (d.lived("lid") && !d.lived("home") && near(WIFE, 2.4)) {
      d.live("home");
      d.say(WORDS.home);
      this.held = 0;
    }
    this.circle.visible = d.lived("lunch") && !d.lived("lid") && seen(LID.x, LID.z, 14);
    this.fill.setDrawRange(0, Math.floor(Math.min(1, this.sought / SEARCH) * RING) * 6);
    this.held = Math.max(0, this.held - dt);
    const lid = this.lid;
    if (this.held > 0) {
      const up = Math.min(1, (HELD - this.held) * 2.5);
      lid.position.set(a.x, d.ground(a.x, a.z) + 0.5 + up * 1.45, a.z); // just over the head: higher and its own message covers it
      lid.rotation.set(1.1, (HELD - this.held) * 2, 0);
      lid.scale.setScalar(2.2);
      lid.visible = here;
    } else if (d.lived("home")) {
      lid.position.copy(d.at.stool);
      lid.rotation.set(0, d.at.face + 0.3, 0);
      lid.scale.setScalar(1.15);
      lid.visible = seen(lid.position.x, lid.position.z, 32);
    } else {
      lid.position.set(LID.x, this.heapY + 0.32, LID.z);
      lid.rotation.set(0.95, -0.6, 0.25); // stood on its edge in the spoil, the star's side up
      lid.scale.setScalar(2);
      lid.visible = d.lived("lunch") && !d.lived("lid") && seen(LID.x, LID.z, 45);
    }
    // one light, always over the next thing to do: the copper once there is a pick for it, the slipped bank, the ruts,
    // then her door. It goes from the copper as soon as something underneath starts to knock
    const copper = heard.pick && d.lived("edge") && this.knocking < 0 ? COPPER : null;
    const next = !d.lived("lunch") ? (d.lived("knocks") ? DIGGING : copper) : !d.lived("lid") ? LID : !d.lived("home") ? WIFE : null;
    // in the ring the column of light goes, so the searcher can see who is coming
    this.lead.visible = !!next && seen(next.x, next.z, 90) && !((next === LID || next === COPPER) && near(next, 2.2));
    if (next) this.lead.position.set(next.x, d.ground(next.x, next.z) + 0.4, next.z);
    // the copper is across the village and the creek from a newcomer: that column stands taller, to clear the trees
    this.lead.scale.y = next === COPPER ? 2 : 1;
    // close enough to walk to: the objective says so, and leaves the column clear (ui/first-loop.css). Her door is the
    // longest walk of the four, so once the knocks have been heard the words carry further
    const step: LitStep = next === COPPER ? "copper" : next === DIGGING ? "bank" : next === LID ? "ruts" : "wife";
    const lit = next && this.lead.visible && Math.hypot(a.x - next.x, a.z - next.z) < (next === COPPER ? 40 : 60) ? step : "";
    if (lit !== this.lit) document.body.dataset.bellLight = this.lit = lit;
  }

  /** test hook */
  state() {
    return { bowl: { x: this.d.at.bowl.x, z: this.d.at.bowl.z }, beacon: this.lead.visible, lead: { x: this.lead.position.x, z: this.lead.position.z }, ruts: LID, sought: this.sought, held: this.held > 0, lid: this.lid.visible ? this.lid.position.toArray() : null, laid: this.laid, since: Number.isFinite(this.since) ? this.since : null, knocking: this.knocking, digging: this.dig.visible, hand: this.hand.visible, lived: BEATS.filter((x) => this.d.lived(x)), stone: this.stone, print: { x: this.d.at.print.x, z: this.d.at.print.z }, tris: [this.bowl, this.hand, this.dig].map((m) => (m.geometry.index?.count ?? 0) / 3) };
  }
}
