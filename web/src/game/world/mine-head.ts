import * as THREE from "three";
import { mergeGeometries } from "three/examples/jsm/utils/BufferGeometryUtils.js";
import { MINE_ENTRANCE } from "../data/mining";
import { ZONES, type ZoneId } from "../data/zones";
import { tag } from "../engine/tag";
import { CATCH } from "../systems/bramRoad";
import { ANSWERS, AT_MOUTH, KNOCKS, LAST, TAPPED, WORDS, advance, answered, atMouth, gutter, kingdomLeg, kingdomRoute, listening, nextOn, onwardLine, overRoute, readStage, turning, type Leg, type Stage } from "../systems/onward";
import type { Colliders } from "./collide";
import { LANTERN, LanternRow, glowing, halo, partsOf } from "./lantern-row";
import { stood } from "./belt-stone";
import { voice } from "./toy-pines";

/**
 * The far end of the way on from Bram (systems/onward.ts): lanterns along the kingdom's roads, and the head of the old mine they
 * come to, with its wheel, its winch, its tally board and the cold air on its stair. Nothing here casts a shadow or a light. The
 * whole of it is made the first time somebody stands in the kingdom, and only what is near is drawn.
 */
export const MINE_HEAD = "/models/kingdom_prop_minehead_a.glb";
type Parts = Promise<Map<string, THREE.BufferGeometry>>;
/** where the model holds each of its loose parts */
const HELD = { wheel: [0, 7.08, 0.3], crank: [5.6, 1.28, -2.2], tally: [4.6, 0, -4], pick: [-5.4, 0, -4] } as const;
const loose = (g: THREE.BufferGeometry, k: keyof typeof HELD) => g.clone().translate(-HELD[k][0], -HELD[k][1], -HELD[k][2]);

/** The boards with a pick on them, each on its own post. Two draws, from near one; none from afar. */
export function pickBoards(root: THREE.Object3D, flat: THREE.Material, parts: Parts, leg: Leg, groundAt: (x: number, z: number) => number, zone: ZoneId, ox = 0) {
  const at = leg.boards.map((b) => ({ x: ox + leg.posts[b.post].x, z: leg.posts[b.post].z, yaw: b.yaw }));
  const meshes: THREE.Mesh[] = [];
  void parts.then((p) => {
    for (const [name, mat] of [["pick-frame", flat], ["pick-glow", new THREE.MeshBasicMaterial({ vertexColors: true, side: THREE.DoubleSide })]] as const) {
      const all = at.map((b) => loose(p.get(name)!, "pick").applyMatrix4(new THREE.Matrix4().makeRotationY(b.yaw).scale(new THREE.Vector3().setScalar(1.45)).setPosition(b.x, groundAt(b.x, b.z) - 1.15, b.z)));
      const m = new THREE.Mesh(mergeGeometries(all)!, mat);
      m.name = "onward-" + name;
      if (name === "pick-glow") (mat as THREE.MeshBasicMaterial).color.setScalar(0.85);
      m.visible = false;
      meshes.push(m);
      root.add(tag(m, "prop", zone));
    }
  }, () => {});
  return { show: (x: number, z: number) => { const near = at.some((b) => Math.hypot(b.x - x, b.z - z) < 45); for (const m of meshes) m.visible = near; } };
}

export type OnwardHost = {
  /** the kingdom once it stands, or null */
  kingdom: () => { root: THREE.Object3D; groundAt: (x: number, z: number) => number } | null;
  flat: THREE.Material;
  col: () => Colliders;
  /** the character in play */
  who: () => string;
  /** the mine can be gone down in this world, and Bram is down */
  on: () => boolean;
  here: () => { zone: ZoneId; x: number; z: number };
  say: (words: string) => void;
  banner: (title: string, sub: string) => void;
  bell: (vol: number, base: number) => void;
  creak: () => void;
  knock: () => void;
  sparks: (x: number, y: number, z: number) => void;
};
type Use = { x: number; z: number; r: number; zone: ZoneId; height: number; radius: number; label: () => string | null; act: () => void };

const X = ZONES.kingdom.ox, AT = { x: X + MINE_ENTRANCE.x, z: MINE_ENTRANCE.z + 1 };
/** beside the way in, turned to it */
const TALLY = { x: X + 114.6, z: 55.6, yaw: 0.35 };
/** out where whoever comes up from the track sees it, square to them; its axle stands this high */
const WINCH = { x: X + 119, z: 56.4, yaw: 0.35, axle: 0.98 };
/** cold air: a glimmer deep in the mouth, and wisps that come out of it low over the ground */
const WISPS = 9, REACH = 7.5;

type Built = { root: THREE.Group; leg: Leg; row: LanternRow; picks: ReturnType<typeof pickBoards>; head: THREE.Group; wheel: THREE.Object3D | null; crank: THREE.Object3D | null; cold: THREE.InstancedMesh | null; warm: THREE.Mesh | null; };

export class OnwardRoad {
  private built: Built | null = null;
  private mine = { who: "", stage: null as Stage };
  /** seconds since somebody came to the mouth; null while the wheel is still */
  private since: number | null = null;
  private t = 0;
  private seen = false;
  private rung = 0;
  /** seconds since the winch was tapped, and how many knocks have been heard, down and back */
  private tapped: number | null = null;
  private heard = 0;
  private routes = { over: overRoute(), kingdom: kingdomRoute() };

  constructor(private host: OnwardHost) { voice.bell = host.bell; }

  // ---- how far this character has come, on this device
  private key = () => "veyrmarch.onward." + this.host.who();
  get stage(): Stage {
    const who = this.host.who();
    if (this.mine.who !== who) {
      let raw: string | null = null;
      try { raw = localStorage.getItem(this.key()); } catch { /* storage is optional */ }
      this.mine = { who, stage: readStage(raw) };
    }
    return this.mine.stage;
  }
  private go(next: Stage) {
    if (next === this.stage) return;
    this.mine = { who: this.host.who(), stage: next };
    try { localStorage.setItem(this.key(), String(next)); } catch { /* storage is optional */ }
  }
  /** The lanterns have caught before their eyes, or they have read a board: they are following it. */
  led = () => { if (this.host.on()) this.go(advance(this.stage, { kind: "led" })); };

  /** The objective while it is followed; null leaves it to the quests. */
  objective(road: boolean): { text: string; sub: string; at: THREE.Vector3 | null; mine: boolean } | null {
    const words = this.host.on() ? onwardLine(this.stage, road) : null;
    const { zone, x, z } = this.host.here();
    // Bram comes before the mine: whoever has read his belt at the gate is on the way back to him
    if (!words) return stood.stone?.objective(this.host.who(), road, { zone, x, z }, ZONES[zone].ox) ?? null;
    if (zone !== "over" && zone !== "kingdom") return { ...words, at: null, mine: true };
    const ox = ZONES[zone].ox, to = nextOn(this.routes[zone], x - ox, z);
    return { ...words, at: new THREE.Vector3(ox + to.x, 0, to.z), mine: false };
  }

  /** For the game's own list, asked for again whenever a land is made. */
  interacts(picks: { x: number; z: number; line: string }[]): Use[] {
    this.build();
    const read = (line: string) => () => { this.host.say(line); this.led(); };
    const board = (zone: ZoneId) => (b: { x: number; z: number; line: string }): Use => ({ x: b.x, z: b.z, r: 2.8, zone, height: 1.6, radius: 0.7, label: () => (this.host.on() ? "Read the pick board" : null), act: read(b.line) });
    const b = this.built, stone = stood.stone;
    return [...picks.map(board("over")), ...(stone ? [{ x: stone.at.x, z: stone.at.z, r: 3, zone: "over" as ZoneId, height: 1.7, radius: 0.9, label: () => stone.label, act: () => stone.read(this.host.who()) }] : []), ...(b ? [
      ...b.leg.boards.map((k) => ({ x: X + b.leg.posts[k.post].x, z: b.leg.posts[k.post].z, line: k.line })).map(board("kingdom")),
      { x: TALLY.x, z: TALLY.z, r: 3, zone: "kingdom" as ZoneId, height: 1.5, radius: 0.9, label: () => "Read the tally board", act: () => (this.host.on() ? read(WORDS.tally)() : this.host.say(WORDS.sealed)) },
      { x: WINCH.x, z: WINCH.z, r: 2.6, zone: "kingdom" as ZoneId, height: 1.2, radius: 0.9, label: () => (this.host.on() && this.tapped === null ? "Tap the winch" : null), act: () => { this.tapped = this.heard = 0; read(WORDS.tap)(); } },
    ] : [])];
  }

  private build() {
    const k = this.host.kingdom();
    if (this.built || !k) return;
    const col = this.host.col(), root = tag(new THREE.Group(), "prop", "kingdom"), head = new THREE.Group();
    root.name = "onward-road";
    k.root.add(root);
    // the head of the mine first: the last lanterns stand clear of it
    const low = Math.min(...[[-2.85, -2.3], [2.85, -2.3], [0, 0]].map(([x, z]) => k.groundAt(AT.x + x, AT.z + z)));
    head.position.set(AT.x, low - 0.3, AT.z);
    root.add(head);
    for (const s of [-1, 1]) {
      col.circle(AT.x + s * 2.85, AT.z - 2.3, 0.28);
      col.circle(AT.x + s * 1.45, AT.z - 1.75, 0.22);
      col.circle(TALLY.x + s * 0.85 * Math.cos(TALLY.yaw), TALLY.z - s * 0.85 * Math.sin(TALLY.yaw), 0.16);
    }
    col.circle(WINCH.x, WINCH.z, 0.8);
    const leg = kingdomLeg((x, z) => !col.hit(X + x, z, 0.5));
    for (const p of leg.posts) col.circle(X + p.x, p.z, 0.24);
    const parts = partsOf(MINE_HEAD);
    const row = new LanternRow(root, this.host.flat, leg.posts.map((p) => new THREE.Matrix4().makeRotationY(p.yaw).setPosition(X + p.x, k.groundAt(X + p.x, p.z) - 0.1, p.z)), "onward", 7, partsOf(LANTERN), () => tag(root, "prop", "kingdom"));
    const b: Built = { root, leg, row, picks: pickBoards(root, this.host.flat, parts, leg, k.groundAt, "kingdom", X), head, wheel: null, crank: null, cold: null, warm: null };
    this.built = b;
    void parts.then((p) => {
      const add = (geo: THREE.BufferGeometry, mat: THREE.Material, name: string, at?: readonly [number, number, number]) => {
        const m = new THREE.Mesh(geo, mat);
        m.name = "mine-" + name;
        if (at) m.position.set(...at);
        m.receiveShadow = true;
        head.add(m);
        return m;
      };
      // the tally board is still: it goes in with the frame
      const tally = new THREE.Matrix4().makeRotationY(TALLY.yaw).setPosition(TALLY.x - AT.x, k.groundAt(TALLY.x, TALLY.z) - head.position.y - 0.08, TALLY.z - AT.z);
      add(mergeGeometries([p.get("frame-frame")!, loose(p.get("tally-frame")!, "tally").applyMatrix4(tally)])!, this.host.flat, "head");
      b.warm = add(loose(p.get("tally-glow")!, "tally").applyMatrix4(tally), new THREE.MeshBasicMaterial({ vertexColors: true, side: THREE.DoubleSide }), "nineteenth");
      b.wheel = add(loose(p.get("wheel-frame")!, "wheel"), this.host.flat, "wheel", HELD.wheel);
      const foot = Math.min(...[[-0.7, 0], [0.7, 0], [0, -0.5], [0, 0.5]].map(([x, z]) => k.groundAt(WINCH.x + x, WINCH.z + z)));
      const at = new THREE.Vector3(WINCH.x - AT.x, foot + WINCH.axle - head.position.y, WINCH.z - AT.z);
      b.crank = add(loose(p.get("crank-frame")!, "crank"), this.host.flat, "crank", [at.x, at.y, at.z]);
      b.crank.rotation.set(0, WINCH.yaw, 0, "YXZ");
      // its stand, and the cable from its drum up over the wheel: still, so one draw
      add(mergeGeometries([loose(p.get("winch-frame")!, "crank").rotateY(WINCH.yaw).translate(at.x, at.y, at.z), cable(at.clone().add(new THREE.Vector3(0, 0.2, 0.1)), new THREE.Vector3(1.25, HELD.wheel[1] + 0.35, 0.3))])!, this.host.flat, "winch");
      const cold = new THREE.InstancedMesh(halo(), glowing(), WISPS + 1);
      cold.name = "mine-cold";
      cold.frustumCulled = false;
      for (let i = 0; i <= WISPS; i++) cold.setColorAt(i, new THREE.Color(0, 0, 0));
      head.add(cold);
      b.cold = cold;
      tag(root, "prop", "kingdom");
    }).catch((e) => console.warn("veyrmarch: the mine head failed to load", e));
  }

  update(dt: number, now: { here: boolean; free: boolean; still: boolean; eye: THREE.Vector3 }) {
    const { zone, x, z } = this.host.here(), on = this.host.on();
    if (now.here && on) {
      const was = this.stage;
      // the word at the mouth waits until nothing covers the view
      if (zone === "mine" || now.free) this.go(advance(was, { kind: "at", zone, x: x - (zone === "kingdom" ? X : 0), z }));
      if (this.stage === "heard" && was !== "heard") this.host.banner(...(WORDS.mouth as [string, string]));
    }
    if (zone === "kingdom") this.build();
    const b = this.built;
    if (!b || zone !== "kingdom" || !now.here) { this.seen = false; return; }
    const near = Math.hypot(AT.x - x, AT.z - z);
    if (!on) this.since = null;
    else if (this.since === null) {
      // it has been running since they last stood here; for anyone else it starts as they come
      if (!this.seen && this.stage === "done" ) this.since = 60;
      else if (now.free && atMouth(x - X, z)) { this.since = now.still ? 60 : 0; this.rung = 0; }
    } else this.since += dt;
    this.seen = true;
    if (!on) this.tapped = null;
    if (this.tapped !== null) {
      this.tapped += dt;
      const beats = [...KNOCKS, ...ANSWERS];
      while (this.heard < beats.length && this.tapped >= beats[this.heard]) {
        if (this.heard < KNOCKS.length) this.host.knock();
        else this.host.bell(0.24, 98);
        if (++this.heard === beats.length) this.host.say(WORDS.answer);
      }
      if (this.tapped >= TAPPED) this.tapped = null;
    }
    const tap = this.tapped;
    const s = this.since;
    b.head.visible = near < 130;
    b.picks.show(on ? x : Infinity, z);
    const first = b.leg.posts.length - AT_MOUTH;
    b.row.update(x, z, now.eye, (i) => {
      if (!on) return 0;
      if (i < first) return 1;
      return s === null ? 0 : Math.max(0, Math.min(1, (s - LAST[i - first]) / CATCH)) * gutter(s) * (tap === null ? 1 : answered(tap));
    });
    if (s !== null && s < 4) {
      // a creak, one low bell far down, and the two lanterns
      const steps = [0, 0.5, LAST[0], LAST[1]];
      while (this.rung < steps.length && s >= steps[this.rung]) {
        const p = b.row.pane[first + this.rung - 2];
        if (this.rung === 0) this.host.creak();
        else if (this.rung === 1) this.host.bell(0.2, 131);
        else if (p) this.host.sparks(p.x, p.y, p.z);
        this.rung++;
      }
    }
    if (!b.head.visible) return;
    if (s !== null && !now.still) {
      const w = turning(s) * dt * (tap === null ? 1 : listening(tap));
      if (b.wheel) b.wheel.rotation.z -= w;
      if (b.crank) b.crank.rotation.x -= w * 2.2;
    }
    if (b.warm) (b.warm.material as THREE.MeshBasicMaterial).color.setScalar(on ? 1 : 0.35);
    if (b.cold) {
      b.cold.visible = on && near < 45;
      if (b.cold.visible) this.breathe(b.cold, now.still ? 0 : dt, s, now.eye, b.head.position);
    }
  }

  /** Cold air coming up the stair and out along the ground: a gust as the wheel starts, a slow breath before and after. */
  private breathe(m: THREE.InstancedMesh, dt: number, s: number | null, eye: THREE.Vector3, at: THREE.Vector3) {
    const gust = s === null || s > 3.5 ? 0 : Math.sin((s / 3.5) * Math.PI);
    this.t += dt * (0.16 + gust * 0.5);
    const mat = new THREE.Matrix4(), p = new THREE.Vector3(), q = new THREE.Quaternion(), k = new THREE.Vector3(), c = new THREE.Color();
    // deep in the mouth
    m.setMatrixAt(0, mat.compose(p.set(0, 1.5, -0.25), q, k.set(1.5, 1.7, 0.2)));
    m.setColorAt(0, c.setRGB(0.1, 0.55, 2.6).multiplyScalar(0.55 + 0.1 * Math.sin(this.t * 7)));
    for (let i = 1; i <= WISPS; i++) {
      const u = (this.t + i / WISPS) % 1, lane = Math.sin(i * 2.4);
      p.set(lane * (0.6 + u * 2.4) + Math.sin(u * 5 + i) * 0.35, 0.75 + 0.45 * u + 0.2 * Math.sin(i * 1.7), -0.6 - u * REACH);
      q.setFromAxisAngle(UP, Math.atan2(eye.x - at.x - p.x, eye.z - at.z - p.z));
      m.setMatrixAt(i, mat.compose(p, q, k.set(1.3 + u * 1.5, 0.35 + u * 0.35, 0.15)));
      m.setColorAt(i, c.setRGB(0.28, 0.8, 3).multiplyScalar(Math.sin(u * Math.PI) * (0.16 + 0.3 * gust)));
    }
    m.instanceMatrix.needsUpdate = m.instanceColor!.needsUpdate = true;
  }

  /** for the checks */
  state = () => ({ stage: this.stage, since: this.since, tapped: this.tapped, heard: this.heard, wheel: this.built?.wheel?.rotation.z ?? null, crank: this.built?.crank?.rotation.x ?? null, posts: this.built?.leg.posts.map((p) => ({ x: p.x, z: p.z })) ?? [], ready: !!this.built?.cold });
}
/** old iron cable from one place to another, with what the packed parts carry */
function cable(a: THREE.Vector3, b: THREE.Vector3): THREE.BufferGeometry {
  const g = new THREE.CylinderGeometry(0.035, 0.035, a.distanceTo(b), 5, 1, true).deleteAttribute("uv");
  g.applyMatrix4(new THREE.Matrix4().compose(a.clone().add(b).multiplyScalar(0.5), new THREE.Quaternion().setFromUnitVectors(UP, b.clone().sub(a).normalize()), new THREE.Vector3(1, 1, 1)));
  const n = g.attributes.position.count, c = new THREE.Color(0x5a4a42);
  return g.setAttribute("color", new THREE.Float32BufferAttribute(Array.from({ length: n * 3 }, (_, i) => [c.r, c.g, c.b][i % 3]), 3));
}
const UP = new THREE.Vector3(0, 1, 0);
