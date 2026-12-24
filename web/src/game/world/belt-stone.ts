import * as THREE from "three";
import type { ZoneId } from "../data/zones";
import { tag } from "../engine/tag";
import { FLY, SECOND, STONE, STONE_R, arrived, backKingdom, backOver, readSent, stoneSpot, trail, type Mood, type Sent } from "../systems/beltStone";
import { nextOn } from "../systems/onward";
import type { Colliders } from "./collide";
import { partsOf } from "./lantern-row";

/** The waystone by the Green Gate (systems/beltStone.ts). Three draws at most, no light and no texture; none from afar. */
const MODEL = "/models/over_prop_beltstone_a.glb", SIGHT = 75;
const GOLD = new THREE.Color(1.15, 1, 0.8), GREEN = new THREE.Color(0.5, 1.15, 0.62);

export class BeltStone {
  readonly root = new THREE.Group();
  readonly at: ReturnType<typeof stoneSpot>;
  private name: THREE.Mesh | null = null;
  private chalk: THREE.Mesh | null = null;
  private rest: THREE.Mesh | null = null;
  private asked = false;
  mood: Mood = "dark";
  /** seconds since it was read while he stands; null when nothing is under way */
  private since: number | null = null;
  private flown = 0;
  private level = 0;
  private kept = { who: "", sent: null as Sent };
  private back = { over: backOver(), kingdom: backKingdom() };
  private line: ReturnType<typeof trail>;

  constructor(parent: THREE.Object3D, private flat: THREE.Material, private groundAt: (x: number, z: number) => number, col: Colliders, open: (x: number, z: number) => boolean,
    private say: (words: string) => void, private spark: (x: number, y: number, z: number) => void) {
    this.at = stoneSpot(open);
    this.line = trail(this.at);
    col.circle(this.at.x, this.at.z, STONE_R);
    this.root.name = "belt-stone";
    this.root.visible = false;
    parent.add(this.root);
  }

  get label() { return this.name ? STONE.label : null; }
  leave() { this.since = null; }

  // ---- how far this character has followed it, on this device
  private key = (who: string) => "veyrmarch.belt." + who;
  sent(who: string): Sent {
    if (this.kept.who !== who) {
      let raw: string | null = null;
      try { raw = localStorage.getItem(this.key(who)); } catch { /* storage is optional */ }
      this.kept = { who, sent: readSent(raw) };
    }
    return this.kept.sent;
  }
  private go(who: string, sent: Sent) {
    this.kept = { who, sent };
    try { localStorage.setItem(this.key(who), String(sent)); } catch { /* storage is optional */ }
  }

  read(who: string) {
    this.say(STONE[this.mood][0]);
    if (this.mood !== "stands") return;
    this.go(who, "back");
    this.since = this.flown = 0;
  }

  /** The objective of somebody sent back by it, or null to leave it to the quests. `road`: the Green Gate's own quest is behind them. */
  objective(who: string, road: boolean, here: { zone: ZoneId; x: number; z: number }, ox: number) {
    if (!road || this.mood !== "stands" || (here.zone !== "over" && here.zone !== "kingdom") || this.sent(who) !== "back") return null;
    if (here.zone === "over" && arrived(here.x, here.z)) { this.go(who, "there"); return null; }
    const to = nextOn(this.back[here.zone], here.x - ox, here.z);
    return { ...STONE.goal, at: new THREE.Vector3(ox + to.x, 0, to.z), mine: false };
  }

  private build() {
    this.asked = true;
    void partsOf(MODEL).then((p) => {
      const { x, z, yaw } = this.at, foot = Math.min(...[[0, 0], [0.8, 0], [-0.8, 0], [0, 0.6], [0, -0.6]].map(([dx, dz]) => this.groundAt(x + dx, z + dz)));
      const here = new THREE.Matrix4().makeRotationY(yaw).setPosition(x, foot - 0.04, z);
      const add = (key: string, mat = this.flat) => {
        const m = new THREE.Mesh(p.get(key)!.clone().applyMatrix4(here), mat);
        m.name = "belt-stone-" + key;
        m.receiveShadow = mat === this.flat;
        this.root.add(m);
        return m;
      };
      add("stone-frame").castShadow = true;
      this.rest = add("rest-frame");
      this.chalk = add("chalk-glow", new THREE.MeshBasicMaterial({ vertexColors: true, color: 0xfff8ec }));
      this.name = add("name-glow", new THREE.MeshBasicMaterial({ vertexColors: true }));
      this.level = -1;
      this.chalk.visible = this.mood !== "dark";
      this.rest.visible = this.mood === "fallen";
      tag(this.root, "prop", "over");
    }).catch((e) => console.warn("veyrmarch: the waystone failed to load", e));
  }

  /** `hum`: how strongly the gate's notes are sounding, 0..1 */
  update(dt: number, now: { lit: boolean; green: boolean; here: boolean; free: boolean; still: boolean; hum: number; x: number; z: number }) {
    this.mood = now.green ? "fallen" : now.lit ? "stands" : "dark";
    this.root.visible = now.here && Math.hypot(now.x - this.at.x, now.z - this.at.z) < SIGHT;
    if (!now.here || this.mood !== "stands") this.since = null;
    if (this.since !== null) {
      const was = this.since;
      this.since += dt;
      for (; !now.still && this.flown < this.line.length && this.since >= 0.4 + this.flown * FLY; this.flown++) {
        const p = this.line[this.flown];
        this.spark(p.x, this.groundAt(p.x, p.z) + 0.7, p.z);
      }
      if (was < SECOND && this.since >= SECOND) { this.say(STONE.stands[1]); this.since = null; }
    }
    if (!this.root.visible) return;
    if (!this.asked) this.build();
    if (!this.name || !this.chalk || !this.rest) return;
    this.chalk.visible = this.mood !== "dark";
    this.rest.visible = this.mood === "fallen";
    const want = this.mood === "dark" ? 0.12 : this.mood === "fallen" ? 0.75 : 0.6 + (now.still ? 0 : 0.75 * now.hum);
    this.level = this.level < 0 || now.still ? want : this.level + (want - this.level) * (1 - Math.exp(-dt * 7));
    (this.name.material as THREE.MeshBasicMaterial).color.copy(this.mood === "fallen" ? GREEN : GOLD).multiplyScalar(this.level);
  }

  state = () => ({ x: this.at.x, z: this.at.z, yaw: this.at.yaw, shown: this.root.visible && !!this.name, mood: this.mood, name: this.level, chalk: !!this.chalk?.visible, rest: !!this.rest?.visible, sent: this.kept.sent, flown: this.flown });
}
/** the one that stands in this world, for the onward road's list of things to read and its objective */
export const stood: { stone: BeltStone | null } = { stone: null };
