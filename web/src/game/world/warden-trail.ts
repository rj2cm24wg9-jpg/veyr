import * as THREE from "three";
import { merge, place, tint } from "../engine/kit";
import { tag } from "../engine/tag";
import type { Colliders } from "./collide";
import type { ZoneId } from "../data/zones";
import type { QuestBook, QuestCtx } from "../systems/quests";
import { BOSSES } from "../data/bosses";
import { BRAM_MAUL, HATCHET, HATCHET_WORDS, HEARTWOOD, HEARTWOOD_WORDS, backAtGrove, closingLines, epilogueMarker, readStage, type EpilogueStage } from "../systems/wardenEpilogue";
import { CHILDREN, CHILD_LINES, GROVE_LANTERNS, OATH_QUEST, TRAIL_QUEST, TURNED_CHILD, WALL_HAND, carryFollow, trailView, type TrailView } from "../systems/wardenTrail";

/**
 * What the Warden trail puts in the world (systems/wardenTrail.ts decides when). At most three draw calls and
 * never all at once: the wooden children stand in the castle, the lanterns in the forest, and the lit hand is
 * over whichever place comes next. No lights and no shadow casters, so every graphics tier draws the same.
 */

export type TrailHost = {
  /** the built root of a zone, or null while it is not built */
  root: (z: ZoneId) => THREE.Object3D | null;
  ground: (x: number, z: number) => number;
  col: () => Colliders;
  eye: () => THREE.Vector3;
  book: () => QuestBook;
  ctx: () => QuestCtx;
  npc: (id: string) => { zone: ZoneId; x: number; z: number } | null;
  start: (quest: string) => void;
  following: () => string | null;
  follow: (quest: string) => void;
  talk: (title: string, role: string, lines: string[], end?: () => void) => void;
  /** the character in play, and what is in their hand */
  char: () => string;
  held: () => string;
  embers: (x: number, y: number, z: number, n: number) => void;
  banner: (title: string, sub: string) => void;
  /** what the reward screen already says when Bram falls */
  bramText: { seal: string };
};
type Use = { x: number; z: number; r: number; zone: ZoneId; label: () => string | null; act: () => void; height: number; radius: number };

const BRASS = 0xc99a45;
const FINGERS = [[-0.4, 0.2], [-0.13, 0.27], [0.13, 0.29], [0.38, 0.23]] as const;

/** An open hand, 0.5 m tall, lying in the xy plane with its fingers up. */
function hand(k = 1): THREE.BufferGeometry[] {
  const g: THREE.BufferGeometry[] = [new THREE.CircleGeometry(0.13 * k, 12).scale(1, 1.12, 1)];
  for (const [lean, len] of FINGERS) g.push(new THREE.CapsuleGeometry(0.031 * k, len * k, 2, 6).scale(1, 1, 0.02).translate(0, (0.1 + len / 2) * k, 0).rotateZ(-lean));
  g.push(new THREE.CapsuleGeometry(0.034 * k, 0.13 * k, 2, 6).scale(1, 1, 0.02).translate(0, 0.17 * k, 0).rotateZ(1.15));
  return g;
}

/** Unlit paint with a see-through edge: a colour and an alpha for every corner, unindexed. */
function rgba(g: THREE.BufferGeometry, hex: number, a: (y: number, x: number) => number): THREE.BufferGeometry {
  const c = new THREE.Color(hex);
  const p = g.getAttribute("position");
  const out = new Float32Array(p.count * 4);
  for (let i = 0; i < p.count; i++) out.set([c.r, c.g, c.b, a(p.getY(i), p.getX(i))], i * 4);
  const plain = g.index ? g.toNonIndexed() : g;
  const col = g.index ? new Float32Array(g.index.count * 4) : out;
  if (g.index) for (let i = 0; i < g.index.count; i++) col.set(out.subarray(g.index.getX(i) * 4, g.index.getX(i) * 4 + 4), i * 4);
  plain.setAttribute("color", new THREE.BufferAttribute(col, 4));
  return plain;
}

/** Those pieces as one geometry, drawn in the order given. */
function joined(parts: THREE.BufferGeometry[]): THREE.BufferGeometry {
  const pos: number[] = [];
  const col: number[] = [];
  for (const g of parts) {
    pos.push(...(g.getAttribute("position").array as Float32Array));
    col.push(...(g.getAttribute("color").array as Float32Array));
    g.dispose();
  }
  const geo = new THREE.BufferGeometry();
  geo.setAttribute("position", new THREE.Float32BufferAttribute(pos, 3));
  geo.setAttribute("color", new THREE.Float32BufferAttribute(col, 4));
  return geo;
}

const unlit = () => new THREE.MeshBasicMaterial({ vertexColors: true, transparent: true, depthWrite: false, fog: false, side: THREE.DoubleSide });

/** A jointed wooden child about a metre tall, its paint rubbed. `reach` lifts one arm to the wall. */
function woodenChild(coat: number, reach: boolean): THREE.BufferGeometry {
  const oak = new THREE.Color(0xa67c50);
  const grain = (g: THREE.BufferGeometry, paint: number, wear = 0.3) => {
    const p = new THREE.Color(paint);
    return tint(g, (x, y, z) => {
      const n = 0.5 + 0.5 * Math.sin(x * 41 + z * 37 + y * 9) * Math.sin(y * 27 + x * 13);
      return p.clone().lerp(oak, n > 1 - wear ? 0.7 : 0).multiplyScalar(0.82 + 0.18 * n);
    });
  };
  const parts: THREE.BufferGeometry[] = [];
  const add = (g: THREE.BufferGeometry, paint: number, x: number, y: number, z: number, rx = 0, rz = 0, wear?: number) => parts.push(place(grain(g, paint, wear), x, y, z, rx, 0, rz));
  add(new THREE.CylinderGeometry(0.24, 0.26, 0.05, 12), 0x5a4128, 0, 0.025, 0);
  for (const s of [-1, 1]) {
    add(new THREE.CylinderGeometry(0.045, 0.038, 0.32, 7), 0x8a6844, s * 0.075, 0.2, 0);
    add(new THREE.SphereGeometry(0.06, 7, 5).scale(1, 0.6, 1.45), 0x2e231b, s * 0.075, 0.075, 0.03);
  }
  const coatShape = [[0.19, 0.3], [0.2, 0.34], [0.165, 0.48], [0.13, 0.62], [0.135, 0.7], [0.115, 0.76], [0.05, 0.79]].map(([r, y]) => new THREE.Vector2(r, y));
  add(new THREE.LatheGeometry(coatShape, 12), coat, 0, 0, 0);
  add(new THREE.TorusGeometry(0.142, 0.016, 5, 14).rotateX(Math.PI / 2), BRASS, 0, 0.565, 0, 0, 0, 0.1);
  for (const y of [0.63, 0.7]) add(new THREE.SphereGeometry(0.015, 5, 4), BRASS, 0, y, 0.133, 0, 0, 0);
  add(new THREE.SphereGeometry(0.118, 12, 9).scale(0.94, 1.08, 0.96), 0xc79a6c, 0, 0.9, 0, 0, 0, 0.12);
  add(new THREE.SphereGeometry(0.127, 12, 6, 0, Math.PI * 2, 0, Math.PI * 0.5).scale(1, 0.95, 1), 0x4a2f1d, 0, 0.925, -0.018, -0.35);
  for (const s of [-1, 1]) add(new THREE.SphereGeometry(0.013, 5, 4), 0x18120e, s * 0.042, 0.91, 0.108, 0, 0, 0);
  for (const s of [-1, 1]) {
    const up = reach && s === 1;
    // the reaching arm runs forward from the shoulder; the others hang
    if (up) {
      add(new THREE.CylinderGeometry(0.032, 0.03, 0.42, 6), coat, s * 0.13, 0.75, 0.2, Math.PI / 2 - 0.12);
      add(new THREE.SphereGeometry(0.045, 7, 5).scale(1, 1.2, 0.5), 0xc79a6c, s * 0.13, 0.775, 0.43, 0, 0, 0.1);
    } else {
      add(new THREE.CylinderGeometry(0.032, 0.03, 0.34, 6), coat, s * 0.17, 0.58, 0, 0, s * 0.16);
      add(new THREE.SphereGeometry(0.036, 6, 5), 0xc79a6c, s * 0.2, 0.4, 0.01, 0, 0, 0.1);
    }
  }
  return merge(parts);
}

function childrenMesh(): THREE.BufferGeometry {
  const coats = [0x7a3a2c, 0x4d5b38, 0x46546b, 0x8c6a2c];
  const parts = CHILDREN.map((c, i) => place(woodenChild(coats[i], c === TURNED_CHILD), c.x, 0, c.z, 0, c.yaw));
  // the brass hand on its worn plate, a little above the wooden one so both read
  const at = (g: THREE.BufferGeometry) => place(g, WALL_HAND.x, 1.02, WALL_HAND.z, 0, WALL_HAND.yaw);
  parts.push(at(tint(new THREE.CylinderGeometry(0.36, 0.38, 0.05, 18).rotateX(Math.PI / 2), 0x3a2a1c)));
  parts.push(at(tint(new THREE.TorusGeometry(0.355, 0.018, 5, 24).translate(0, 0, 0.03), 0x8a6630)));
  for (const g of hand(1.0)) parts.push(at(tint(g.translate(0, -0.08, 0.05), 0xe8b85c)));
  return merge(parts);
}

function lanternsMesh(ground: TrailHost["ground"]): THREE.BufferGeometry[] {
  const solid: THREE.BufferGeometry[] = [];
  const lit: THREE.BufferGeometry[] = [];
  GROVE_LANTERNS.forEach((p, i) => {
    const y = ground(p.x, p.z);
    const yaw = i * 1.7;
    const s = (g: THREE.BufferGeometry, c: number, x: number, h: number, z = 0, rz = 0) => solid.push(place(place(tint(g, c), x, h, z, 0, 0, rz), p.x, y, p.z, 0, yaw));
    s(new THREE.CylinderGeometry(0.055, 0.085, 2.3, 6), 0x7d6040, 0, 1.0);
    s(new THREE.BoxGeometry(0.62, 0.06, 0.07), 0x7d6040, 0.2, 2.02, 0, 0.06);
    s(new THREE.CylinderGeometry(0.03, 0.15, 0.12, 6), 0x2c2a2a, 0.42, 1.9);
    s(new THREE.CylinderGeometry(0.12, 0.13, 0.04, 6), 0x2c2a2a, 0.42, 1.55);
    // a strip of cloth and a stone or two at the foot
    s(new THREE.BoxGeometry(0.05, 0.42, 0.02), i % 2 ? 0x7a3a2c : 0xb59a5a, -0.04, 1.62, 0.07, 0.08);
    for (let k = 0; k < 3; k++) s(new THREE.IcosahedronGeometry(0.12 + k * 0.03, 0), 0x7c766a, Math.cos(k * 2.2 + i) * 0.2, 0.05, Math.sin(k * 2.2 + i) * 0.2);
    const flame = [rgba(new THREE.CylinderGeometry(0.095, 0.105, 0.27, 6), 0xffa436, () => 1), rgba(new THREE.CylinderGeometry(0.1, 0.04, 0.16, 6), 0xffe2a0, () => 1)];
    // a soft halo on three crossed discs, so it holds from any side
    for (let k = 0; k < 3; k++) flame.push(rgba(new THREE.CircleGeometry(0.62, 14).rotateY((k * Math.PI) / 3), 0xff9a34, (hy, hx) => (Math.hypot(hx, hy) < 0.05 ? 0.3 : 0)));
    for (const g of flame) lit.push(place(place(g, 0.42, 1.71, 0), p.x, y, p.z, 0, yaw));
  });
  return [merge(solid), joined(lit)];
}

/** The hand that hangs over what comes next: warm on a soot rim, so it reads against sky, stone and leaf. */
function markerMesh(): THREE.Mesh {
  const parts = [
    rgba(new THREE.CircleGeometry(0.62, 20).translate(0, 0.1, -0.03), 0xffa03c, (y, x) => (Math.hypot(x, y - 0.1) < 0.1 ? 0.5 : 0)),
    ...hand(1.16).map((g) => rgba(g.translate(0, -0.02, -0.015), 0x2a1710, () => 0.8)),
    ...hand(1).map((g) => rgba(g, 0xffc768, () => 1)),
  ];
  const m = new THREE.Mesh(joined(parts), unlit());
  m.name = "warden-marker";
  m.renderOrder = 3;
  m.visible = false;
  return tag(m, "fx", "shared");
}

/** how high the hand hangs over each kind of place, and how near a player may come before it bows out */
const HANG = { child: [1.75, 1.6], stone: [3.05, 2.6], boss: [5.4, 17], grove: [5.4, 14], gate: [4.2, 9], roof: [5.6, 3], npc: [2.45, 2.2] } as const;

export class WardenTrail {
  private marker = markerMesh();
  private solid = new THREE.MeshLambertMaterial({ vertexColors: true });
  private glow = unlit();
  private children: THREE.Mesh | null = null;
  private lanterns: THREE.Group | null = null;
  private view: TrailView = { here: false, child: null, marker: null, lit: false };
  private wait = 0;
  /** embers still to rise, one lantern after another towards the shrine; null when none are due */
  private rise: { next: number; at: number } | null = null;
  /** seconds until the word on the heartwood, once the grove's own banner has been read; null when none is due */
  private hint: number | null = null;
  /** this character had the heartwood with them on the way to the smith, so a hatchet in the bag is newly made */
  private carried = "";
  private walked: { char: string; stage: EpilogueStage } = { char: "", stage: 0 };

  constructor(private host: TrailHost) {}

  /** For the game's own interact list; the child answers only once Cookie is down. */
  interacts(): Use[] {
    const act = () => {
      const offered = trailView(this.host.book(), this.host.ctx()).child === "offer";
      this.host.talk("The turned child", "Cookie's nursery", offered ? CHILD_LINES.offer : CHILD_LINES.after, offered ? () => {
        this.host.start(TRAIL_QUEST);
        this.host.follow(TRAIL_QUEST);
      } : undefined);
    };
    const label = () => (this.view.child === "offer" ? "Look under the hand" : this.view.child === "look" ? "The brass hand" : null);
    return [{ x: TURNED_CHILD.x, z: TURNED_CHILD.z, r: 2.3, zone: "castle", label, act, height: 0.9, radius: 0.5 }];
  }

  /** Sera's last word after the oath, for the game's talk; hearing it out sends the hand to the grove. */
  closing(npc: string): { lines: string[]; end: () => void } | null {
    const lines = closingLines(npc, this.host.held(), this.host.book(), this.host.ctx(), this.stage());
    return lines && { lines, end: () => this.walk(1) };
  }

  private key = () => "veyrmarch.wardenEpilogue." + this.host.char();
  private stage(): EpilogueStage {
    const char = this.host.char();
    if (this.walked.char !== char) {
      let raw: string | null = null;
      try { raw = localStorage.getItem(this.key()); } catch { /* storage is optional */ }
      this.walked = { char, stage: readStage(raw) };
    }
    return this.walked.stage;
  }
  private walk(stage: EpilogueStage) {
    this.walked = { char: this.host.char(), stage };
    try { localStorage.setItem(this.key(), String(stage)); } catch { /* storage is optional */ }
  }

  /** The second visit: embers go up from the lanterns in turn and last from his shrine, ahead of whoever is walking in. */
  private revisit(dt: number) {
    if (!this.rise) return;
    if ((this.rise.at -= dt) > 0) return;
    const p = GROVE_LANTERNS[this.rise.next++];
    if (p) {
      this.host.embers(p.x, this.host.ground(p.x, p.z) + 1.8, p.z, 14);
      this.rise.at = 0.2;
      return;
    }
    this.host.embers(BOSSES.bram.x, this.host.ground(BOSSES.bram.x, BOSSES.bram.z) + 1.4, BOSSES.bram.z, 70);
    this.rise = null;
  }

  /** The heartwood on its way to the smith, and the hatchet he makes of it. */
  private smithing(ctx: QuestCtx, stage: EpilogueStage) {
    if (stage !== 2) return;
    const char = this.host.char();
    if (ctx.count(HATCHET) > 0) {
      this.walk(3);
      if (this.carried !== char) return;
      this.host.embers(ctx.x, this.host.ground(ctx.x, ctx.z) + 0.5, ctx.z, 10);
      this.host.banner(HATCHET_WORDS.title, HATCHET_WORDS.sub);
    } else if (ctx.count(HEARTWOOD) > 0) this.carried = char;
  }

  update(dt: number, time: number) {
    this.revisit(dt);
    if (this.hint !== null && (this.hint -= dt) <= 0) {
      this.hint = null;
      if (this.stage() === 2 && this.host.ctx().count(HEARTWOOD) > 0) this.host.banner(HEARTWOOD_WORDS.title, HEARTWOOD_WORDS.sub);
    }
    if ((this.wait -= dt) <= 0) {
      this.wait = 0.25;
      this.view = trailView(this.host.book(), this.host.ctx());
      if (carryFollow(this.host.book(), this.host.following())) this.host.follow(OATH_QUEST);
      const [book, ctx, stage] = [this.host.book(), this.host.ctx(), this.stage()];
      this.view.marker ??= epilogueMarker(book, ctx, stage);
      if (backAtGrove(book, ctx, stage)) {
        this.walk(2);
        this.rise = { next: 0, at: 0 };
        this.hint = 6;
        const { seal } = this.host.bramText; // "The thorn maul · The shrine is quiet again."
        this.host.banner("Ruined shrine", this.host.held() === BRAM_MAUL ? seal : seal.split(" · ").pop()!);
      }
      this.smithing(ctx, stage);
      this.dress();
    }
    this.hang(time);
  }

  /** Puts up what this moment needs, once its zone stands. */
  private dress() {
    const castle = this.host.root("castle");
    if (this.view.here && castle && !this.children) {
      this.children = tag(new THREE.Mesh(childrenMesh(), this.solid), "prop", "castle");
      this.children.name = "warden-children";
      castle.add(this.children);
      // solid only once the fight is over: nothing is added to the floor Cookie is fought on
      for (const c of CHILDREN) this.host.col().circle(c.x, c.z, 0.28, () => !!this.view.child);
    }
    if (this.children) this.children.visible = this.view.here;
    const over = this.host.root("over");
    if (this.view.lit && over && !this.lanterns) {
      const [solid, lit] = lanternsMesh(this.host.ground);
      this.lanterns = tag(new THREE.Group(), "prop", "over");
      this.lanterns.name = "warden-lanterns";
      this.lanterns.add(new THREE.Mesh(solid, this.solid), new THREE.Mesh(lit, this.glow));
      over.add(this.lanterns);
      for (const p of GROVE_LANTERNS) this.host.col().circle(p.x, p.z, 0.16, () => this.view.lit);
    }
    if (this.lanterns) this.lanterns.visible = this.view.lit;
  }

  private hang(time: number) {
    const m = this.view.marker;
    this.marker.visible = false;
    if (!m) return;
    const at = "npc" in m ? this.host.npc(m.npc) : m;
    const ctx = this.host.ctx();
    if (!at || at.zone !== ctx.zone) return;
    const root = this.host.root(at.zone);
    if (!root) return;
    const [up, near] = HANG["npc" in m ? "npc" : m.over];
    const d = Math.hypot(at.x - ctx.x, at.z - ctx.z);
    if (d < near || d > 90) return;
    if (this.marker.parent !== root) root.add(this.marker);
    const eye = this.host.eye();
    this.marker.position.set(at.x, this.host.ground(at.x, at.z) + up + Math.sin(time * 1.8) * 0.07, at.z);
    this.marker.rotation.y = Math.atan2(eye.x - at.x, eye.z - at.z);
    // grows a little with distance so it can be found through the trees
    this.marker.scale.setScalar(1.15 + Math.min(1.6, d / 32));
    const mat = this.marker.material as THREE.MeshBasicMaterial;
    mat.opacity = Math.min(1, (d - near) / 1.5);
    // tall houses stand all round the smithy: in town the hand glows through them
    mat.depthTest = !("over" in m && m.over === "roof");
    this.marker.visible = true;
  }

  dispose() {
    for (const o of [this.marker, this.children, this.lanterns]) {
      o?.removeFromParent();
      o?.traverse((x) => (x as THREE.Mesh).geometry?.dispose());
    }
    (this.marker.material as THREE.Material).dispose();
    this.solid.dispose();
    this.glow.dispose();
  }
}
