import * as THREE from "three";
import type { Decal } from "../../engine/fx.ts";
import { ZONES } from "../../data/zones.ts";
import type { BossEnv } from "../bossapi.ts";
import type { PlayerState } from "../env.ts";

/**
 * The errand that calls the Shift Below up, and the landing after it is stopped.
 *
 * Nineteen tins came up and the board lists eighteen men. Three punched tags lie on the way down, the mine's spare
 * shift pin is in the Cart Hall. Hang the tags on the rack, then pull the lift: it comes up empty. Pull it again.
 *
 * Like the cranks, everything is done by walking up to it, so whoever runs the zone sees any player do it. The errand
 * is remembered through a lost fight (no second summoning), but not through leaving the game: that needs a world flag.
 */

const X = ZONES.mine.ox;
export const TAGS = [
  { x: 2.6, z: 4.6, name: "the pithead", wear: "sharp-edged, hardly worn" },
  { x: 4.2, z: 12.4, name: "the Lantern Room", wear: "worn at one corner" },
  { x: -6.6, z: 26.6, name: "the Abandoned Cut", wear: "worn smooth" },
] as const;
export const PIN = { x: 8.2, z: 45.4 } as const;
export const RACK = { x: 0.6, z: 53.6 } as const;
export const PULL = { x: -4.6, z: 57 } as const;
/** after it falls: the food lift, and the broken floor by the wreck */
export const FOOD = { x: 0.4, z: 64.8 } as const;
export const SEAM = { x: -4.8, z: 62 } as const;

const REACH = 1.5;
const HOLD = { rack: 0.9, pull: 1 } as const;
/** the first pull: how long the empty cage takes to rise and sink again */
export const EMPTY = 3.6;
const HELP = 0x4fbf9a;

export const STORY_PARTS = ["tag", "disc", "pin", "rack", "bell", "food", "seam", "veins"] as const;
export type StoryParts = Record<(typeof STORY_PARTS)[number], THREE.BufferGeometry>;

export class ShiftStory {
  /** one bit for each tag in hand */
  tags = 0;
  pin = false;
  hung = false;
  /** 2: it is coming */
  pulls = 0;
  /** seconds left of the empty cage's trip */
  empty = 0;
  turn = 0;

  /** the last notice read out, and how long before it may be repeated */
  private told = 0;
  private last = "";
  private env: BossEnv;
  private group = new THREE.Group();
  private after = new THREE.Group();
  private posts: THREE.Group[] = [];
  private pinMesh: THREE.Mesh;
  private hungDiscs: THREE.Mesh[] = [];
  private food: THREE.Mesh;
  private rope: THREE.Mesh;
  private ropeGeo = new THREE.CylinderGeometry(0.03, 0.03, 1, 5).translate(0, 0.5, 0);
  private mat = new THREE.MeshLambertMaterial({ vertexColors: true, emissive: 0x0a0704 });
  private brass = new THREE.MeshLambertMaterial({ vertexColors: true });
  private ore = new THREE.MeshLambertMaterial({ vertexColors: true });
  private ring: Decal | null = null;

  constructor(env: BossEnv, parent: THREE.Object3D, geo: StoryParts) {
    this.env = env;
    const add = (n: keyof StoryParts, at: { x: number; z: number }, yaw: number, to: THREE.Object3D, mat: THREE.Material = this.mat) => {
      const m = new THREE.Mesh(geo[n], mat);
      m.name = "shift-" + n;
      m.position.set(X + at.x, env.groundAt(X + at.x, at.z) || 0, at.z);
      m.rotation.y = yaw;
      m.castShadow = m.receiveShadow = true;
      m.userData.cat = "actor";
      to.add(m);
      return m;
    };
    for (const t of TAGS) {
      const g = new THREE.Group();
      add("tag", t, Math.PI, g);
      const d = add("disc", { x: t.x, z: t.z - 0.32 }, Math.PI, g, this.brass);
      d.position.y += 1.34;
      this.posts.push(g);
      this.group.add(g);
    }
    this.pinMesh = add("pin", PIN, 0.6, this.group, this.brass);
    add("rack", RACK, Math.PI, this.group);
    for (let i = 0; i < 3; i++) {
      const d = add("disc", { x: RACK.x + 0.45 - i * 0.45, z: RACK.z - 0.1 }, Math.PI, this.group, this.brass);
      d.position.y += 1.5;
      this.hungDiscs.push(d);
    }
    add("bell", PULL, Math.PI, this.group);
    this.food = add("food", FOOD, 0.35, this.after);
    this.rope = new THREE.Mesh(this.ropeGeo, this.mat);
    this.rope.position.copy(this.food.position);
    this.rope.userData.cat = "actor";
    // the rope borrows the paint material: give it a colour to read
    this.ropeGeo.setAttribute("color", new THREE.Float32BufferAttribute(new Float32Array(this.ropeGeo.attributes.position.count * 3).fill(0.06), 3));
    this.after.add(this.rope);
    add("seam", SEAM, 0.4, this.after);
    add("veins", SEAM, 0.4, this.after, this.ore);
    parent.add(this.group, this.after);
    this.present(false, false, 0);
  }

  /** The errand opens once Bram has fallen, by whatever way you came. */
  get open() {
    return this.env.flag?.("bram") === true;
  }
  get ready() {
    return this.open && this.pulls >= 2;
  }
  private get all() {
    return this.tags === 7 && this.pin;
  }

  forget() {
    this.tags = this.pulls = this.empty = this.turn = this.told = 0;
    this.pin = this.hung = false;
    this.last = "";
  }

  private near(at: { x: number; z: number }, r = REACH): PlayerState | undefined {
    return this.env.players().find((q) => q.zone === "mine" && !q.dead && Math.hypot(q.x - X - at.x, q.z - at.z) <= r);
  }

  private word(text: string, at: { x: number; z: number }, up = 2.4, kind: "info" | "crit" = "crit") {
    const x = X + at.x;
    if (!this.env.heard(x, at.z, "mine", 16)) return;
    // long enough to want the message box, which waits to be read
    if (this.env.say) this.env.say(text);
    else this.env.floater(text, x, (this.env.groundAt(x, at.z) || 0) + up, at.z, kind);
  }

  /** What still has to be found, in the words of the board. */
  missing(): string {
    const left: string[] = TAGS.filter((_, i) => !(this.tags & (1 << i))).map((t) => t.name);
    const tags = left.length ? `Tag${left.length > 1 ? "s" : ""} missing: ${left.join(", ")}` : "";
    const pin = this.pin ? "" : "Spare pin: the Cart Hall";
    return [tags, pin].filter(Boolean).join(" · ");
  }

  /** Runs where the zone runs, while nothing has come up yet. */
  think(dt: number) {
    if (this.empty > 0) {
      this.empty = Math.max(0, this.empty - dt);
      if (this.empty === 0) this.word("Empty. Pull it again.", PULL, 3);
      return;
    }
    this.told = Math.max(0, this.told - dt);
    const say = (text: string, at: { x: number; z: number }) => {
      if (this.told > 0 && text === this.last) return;
      this.told = 5;
      this.last = text;
      this.word(text, at, 2.6, "info");
    };
    if (!this.open) {
      if (this.near(RACK) || this.near(PULL)) say("Chained and sealed: a warden's toll mark. Bram's.", this.near(RACK) ? RACK : PULL);
      return;
    }
    TAGS.forEach((t, i) => {
      if (!(this.tags & (1 << i)) && this.near(t)) this.set({ tags: this.tags | (1 << i) });
    });
    if (!this.pin && this.near(PIN)) this.set({ pin: true });

    const hold = (on: boolean, time: number) => {
      this.turn = on ? Math.min(1, this.turn + dt / time) : Math.max(0, this.turn - dt * 0.6);
      return on && this.turn >= 1;
    };
    if (!this.hung) {
      const at = this.near(RACK);
      if (at && !this.all) say(this.missing(), RACK);
      if (hold(!!at && this.all, HOLD.rack)) this.set({ hung: true });
    } else if (this.pulls < 2 && hold(!!this.near(PULL), HOLD.pull)) this.set({ pulls: this.pulls + 1 });
    if (this.near(PULL) && !this.hung) say("The lift will not run without its tags.", PULL);
  }

  /** Every client says and shows a step the same way, whether it decided it or was told. */
  private set(s: { tags?: number; pin?: boolean; hung?: boolean; pulls?: number }) {
    const { env } = this;
    const glint = (at: { x: number; z: number }) => {
      const x = X + at.x;
      env.sparks.burst(14, x, (env.groundAt(x, at.z) || 0) + 1.3, at.z, 2.4, 0xffd080, 0.6, 0.12, { up: 1.5, grav: 3 });
      if (env.heard(x, at.z, "mine", 16)) env.audio.clack();
    };
    const tags = s.tags ?? this.tags;
    TAGS.forEach((t, i) => {
      if (!(tags & (1 << i)) || this.tags & (1 << i)) return;
      const n = [0, 1, 2].filter((k) => tags & (1 << k)).length;
      this.word(`Punched tag ${n} of 3: ${t.wear}`, t);
      glint(t);
    });
    if (s.pin && !this.pin) {
      this.word("The mine's spare shift pin", PIN);
      glint(PIN);
    }
    if (s.hung && !this.hung) {
      this.word("Three tags, least worn to most. The board is full.", RACK);
      glint(RACK);
    }
    const pulls = s.pulls ?? this.pulls;
    if (pulls > this.pulls) {
      glint(PULL);
      if (pulls === 1) this.empty = EMPTY;
      this.word(pulls === 1 ? "The cable runs. Something is coming up." : "It is heavier this time.", PULL, 3);
    }
    if (s.hung !== this.hung || pulls !== this.pulls) this.turn = 0;
    this.tags = tags;
    this.pin = s.pin ?? this.pin;
    this.hung = s.hung ?? this.hung;
    this.pulls = pulls;
  }

  snap(): [number, number, number] {
    const r = (v: number) => Math.round(v * 100) / 100;
    return [this.tags | (this.pin ? 8 : 0) | (this.hung ? 16 : 0) | (this.pulls << 5), r(this.turn), r(this.empty)];
  }

  applySnap(q: unknown) {
    if (!Array.isArray(q) || q.length !== 3 || !q.every(Number.isFinite)) return;
    const [bits, turn, empty] = q as [number, number, number];
    this.set({ tags: bits & 7, pin: !!(bits & 8), hung: !!(bits & 16), pulls: (bits >> 5) & 3 });
    this.turn = Math.max(0, Math.min(1, turn));
    this.empty = Math.max(0, empty);
  }

  /** 0..1: how far up the empty cage is on its trip */
  get rise() {
    return this.empty > 0 ? Math.sin(Math.PI * (1 - this.empty / EMPTY)) : 0;
  }

  /** `sealed`: before the fight; `over`: after it. */
  present(sealed: boolean, over: boolean, dt: number) {
    const { env } = this;
    void dt;
    const t = env.time;
    const open = this.open;
    this.group.visible = sealed || !over;
    this.after.visible = over;
    // brass that wants to be found catches the light
    const glint = 0.12 + 0.12 * Math.max(0, Math.sin(t * 2.6));
    this.brass.emissive.setRGB(glint, glint * 0.62, glint * 0.2);
    this.posts.forEach((g, i) => (g.children[1].visible = open && !(this.tags & (1 << i))));
    this.pinMesh.visible = open && !this.pin;
    this.hungDiscs.forEach((d) => (d.visible = this.hung));
    if (over) {
      // it carries food down as well as metal up
      const y = 1.5 + 1.25 * Math.sin(t * 0.35);
      const g = env.groundAt(this.food.position.x, this.food.position.z) || 0;
      this.food.position.y = g + Math.max(0.02, y);
      this.rope.position.y = this.food.position.y + 1.85;
      this.rope.scale.y = Math.max(0.1, 7.6 - (this.rope.position.y - g));
      const c = 0.35 + 0.2 * Math.sin(t * 1.3);
      this.ore.emissive.setRGB(0.02, c * 0.3, c);
    }
    // one ring at a time: the next thing to walk to, once you are close enough to see it
    let at: { x: number; z: number } | null = null;
    if (sealed && open && this.empty <= 0) {
      const next = this.hung ? [PULL] : this.all ? [RACK] : [...TAGS.filter((_, i) => !(this.tags & (1 << i))), ...(this.pin ? [] : [PIN])];
      at = next.find((s) => Math.hypot(env.player.x - X - s.x, env.player.z - s.z) < 11) ?? null;
      if (this.hung && this.pulls >= 2) at = null;
    }
    if (at) {
      const x = X + at.x;
      (this.ring ??= env.decals.get()).show(0, x, env.groundAt(x, at.z) || 0, at.z, 0, at === RACK || at === PULL ? REACH : 0.9, at === RACK || at === PULL ? this.turn : 0, { color: HELP });
    } else this.clear();
  }

  clear() {
    this.env.decals.release(this.ring);
    this.ring = null;
  }

  dispose(): { dispose(): void }[] {
    this.clear();
    this.group.removeFromParent();
    this.after.removeFromParent();
    return [this.mat, this.brass, this.ore, this.ropeGeo];
  }
}
