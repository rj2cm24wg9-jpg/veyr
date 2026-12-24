import { BufferGeometry, Float32BufferAttribute, Matrix3, PlaneGeometry, Vector3, type BufferAttribute, Matrix4 } from "three";
import type { Closing } from "./hearthfen-closing.ts";
import { note, recall } from "./hearthfen-memory.ts";
import { whose } from "./seam-memory.ts";
import { BOW_0_MESH, COIL_0_MESH, COIL_1_MESH, COIL_2_MESH, HIDE_0_MESH, HIDE_1_MESH, HIDE_2_MESH, PICK_0_MESH, ROLL_0_MESH, ROLL_1_MESH, ROLL_2_MESH } from "./hearthfen-market-meshes.ts";

/**
 * What Corrin has laid out. Each thing bought comes off the counter, a SOLD OUT tag stands where the last one was, and
 * the counter is filled again at dawn. It is the look of the stall only: nothing is saved or sent, and the shop itself
 * (data/shops.ts) never runs short.
 */
export const STOCK = { mat_leather: 3, cons_bandage: 3, mat_fibre: 3, wpn_stone_pick: 1, wpn_hunting_bow: 1 } as const;
type Item = keyof typeof STOCK;
const ITEMS = Object.keys(STOCK) as Item[];

/** The counter's pieces; the highest numbered of each goes first. */
export const UNITS: readonly { mesh: string; item: Item; n: number }[] = ([
  ["mat_leather", [HIDE_0_MESH, HIDE_1_MESH, HIDE_2_MESH]],
  ["cons_bandage", [ROLL_0_MESH, ROLL_1_MESH, ROLL_2_MESH]],
  ["mat_fibre", [COIL_0_MESH, COIL_1_MESH, COIL_2_MESH]],
  ["wpn_stone_pick", [PICK_0_MESH]],
  ["wpn_hunting_bow", [BOW_0_MESH]],
] as const).flatMap(([item, meshes]) => meshes.map((mesh, n) => ({ mesh, item, n })));

/** The stall stands shut for nearly twelve game hours (90 s each): gone for eleven, you may have missed the whole night. */
export const AWAY_MS = 11 * 90_000;

/** The hour a new morning's goods are out: resting through a night wakes you at 6.6. */
const DAWN = 6.5;
/** The most the clock ever jumps on (resting from dusk to dawn): more than this is it being put right, backwards. */
const SKIP = 13;

/** What Corrin is after, turn about by the calendar (UTC): hide off the animals north of the village, and the copper
 * a Stone Pick opens. Both fetch at least a crown, or he could not be sold them. The day is the one the page was
 * loaded on, so the board and the post never disagree. */
export const WANTS = ["mat_leather", "mat_copper"] as const;
export const DAY = Math.floor(Date.now() / 86_400_000);
export const wanted = (day = DAY) => WANTS[day % WANTS.length];

export class Stock {
  /** `kept`: the name it is remembered by over a reload; none, and it is not. */
  private kept?: string;
  constructor(kept?: string) { this.kept = kept; }
  private owner = "";
  private keep() { if (this.kept) note(this.kept, { ...this.left, hour: this.seen, back: this.back, over: this.spare }); }
  /** How many of what is on the counter came from you. */
  private back: Partial<Record<Item, number>> = {}; // kept oldest sale first
  /** What the chalkboard names: the last thing you sold him that is still marked on the counter. */
  latest(): Item | undefined {
    this.sync();
    return (Object.keys(this.back) as Item[]).reverse().find((i) => this.back[i]);
  }
  /** How many of one thing on the counter came from you. */
  yours(item: Item): number { this.sync(); return this.back[item] ?? 0; }
  private spare?: Item;
  /** The day the want was last met, and whether that was the newest sale. Its own note: a night away must not open it again. */
  private metOn?: number;
  /** Today, by which the want is chosen and met. */
  day = DAY;
  private metLast = false;
  wantOpen(): boolean { this.sync(); return this.kept !== undefined && this.metOn !== this.day; }
  wantMet(): boolean { this.sync(); return this.metOn === this.day; }
  wantNewest(): boolean { this.sync(); return this.metLast; }
  /** What you last sold him, if his counter had no room for any of it. */
  over(): Item | undefined { this.sync(); return this.spare; }
  /** The last game hour it was told. */
  private seen?: number;
  /** Told the hour as the clock moves, so a dawn is seen once however it came: waited for, or slept through. */
  tick(hour: number) {
    this.sync(); // the hour last seen must be this character's own
    const from = this.seen;
    if (from === undefined) return void (this.seen = hour);
    const gone = (hour - from + 24) % 24, toDawn = (DAWN - from + 24) % 24;
    if (gone >= 23) return; // a hair backwards: keep what was seen, so dawn is not crossed twice
    this.seen = hour;
    if (toDawn > 0 && gone >= toDawn && gone <= SKIP) this.restock();
  }
  /** Another character may be playing in the same tab: theirs is another note. */
  sync() { if (this.kept && this.owner !== whose()) this.load(); }
  /** As the character left it, unless a night has passed since. */
  load() {
    this.seen = undefined;
    this.owner = whose();
    this.restock(false); // full, without writing over the note
    const day = this.kept ? recall("want")?.v.day : undefined;
    this.metOn = typeof day === "number" ? day : undefined;
    this.metLast = this.kept ? recall("want")?.v.last === true : false;
    const n = this.kept ? recall(this.kept) : undefined;
    if (!n || n.age > AWAY_MS) return;
    if (typeof n.v.hour === "number" && n.v.hour >= 0 && n.v.hour < 24) this.seen = n.v.hour;
    for (const item of ITEMS) {
      const q = n.v[item];
      if (typeof q === "number" && Number.isInteger(q) && q >= 0 && q <= STOCK[item]) this.left[item] = q;
    }
    this.spare = ITEMS.find((i) => i === n.v.over);
    // in the order they were kept, so the newest sale is still the newest
    for (const [k, b] of Object.entries((n.v.back ?? {}) as Record<string, unknown>)) {
      const item = ITEMS.find((i) => i === k);
      if (item && typeof b === "number" && Number.isInteger(b) && b > 0 && b <= this.left[item]) this.back[item] = b;
    }
  }
  left: Record<Item, number> = { ...STOCK };
  private asked: Partial<Record<Item, number>> = {};
  /** Ask for `n` before the sale is sent: null if the counter has not got them, counting sales not yet answered.
   * Call what it returns once the answer is in. */
  hold(item: string, n: number, hour?: number): (() => void) | null {
    if (!(item in STOCK)) return () => {};
    this.sync();
    if (hour !== undefined) this.tick(hour);
    const k = item as Item, waiting = this.asked[k] ?? 0;
    if (n > this.left[k] - waiting) return null;
    this.asked[k] = waiting + n;
    return () => { this.asked[k] = (this.asked[k] ?? 0) - n; };
  }
  private night = false;
  private dirty = false;
  /** Is there one left to buy: what the shop window greys its button by. */
  has(item: string, hour: number) {
    const done = this.hold(item, 1, hour);
    done?.();
    return done !== null;
  }
  /** What the shop window writes after a name: how many are on the counter. */
  tail(item: string) {
    if (!(item in STOCK)) return "";
    this.sync();
    const left = this.left[item as Item];
    if (!left) return " · sold\u00a0out";
    // the count wraps as one on a phone
    return this.back[item as Item] ? ` · restocked · ${left}\u00a0on\u00a0counter` : ` · ${left}\u00a0left`;
  }
  /** And after the stall's own name, once anything has gone: when to come back. */
  sign() {
    this.sync();
    return ITEMS.some((i) => !this.left[i]) ? " · more at dawn" : "";
  }
  sold(item: string, n: number, hour?: number) {
    if (hour !== undefined) this.tick(hour);
    if (!(item in STOCK) || !(n > 0)) return;
    this.sync();
    if (this.spare === item) this.spare = undefined;
    this.left[item as Item] = Math.max(0, this.left[item as Item] - Math.floor(n));
    this.back[item as Item] = Math.max(0, (this.back[item as Item] ?? 0) - Math.floor(n));
    this.dirty = true;
    this.keep();
  }
  /** What Corrin buys from you goes back out, if it is a thing he lays out and there is room. */
  bought(item: string, n: number, hour?: number) {
    if (hour !== undefined) this.tick(hour);
    if (!(n > 0)) return;
    this.sync();
    const meets = item === wanted(this.day) && this.metOn !== this.day;
    if (meets) this.metOn = this.day;
    // which was sold last, the want or something he lays out, is kept with the day
    if (meets || (item in STOCK && this.metLast)) {
      this.metLast = meets;
      if (this.kept) note("want", { day: this.metOn, last: meets });
    }
    if (meets) this.dirty = true; // the boards take WANTED down
    if (!(item in STOCK)) return;
    const k = item as Item;
    const was = this.left[k];
    this.left[k] = Math.min(STOCK[k], was + Math.floor(n));
    this.spare = this.left[k] === was ? k : undefined;
    if (this.spare) return void this.keep();
    const mine = (this.back[k] ?? 0) + this.left[k] - was;
    delete this.back[k]; // to the end: the newest
    this.back[k] = mine;
    this.dirty = true;
    this.keep();
  }
  restock(save = true) {
    this.left = { ...STOCK };
    this.back = {};
    this.spare = undefined;
    this.night = false;
    this.dirty = true;
    if (save) this.keep();
  }
  /** `closing`: how far the stall is shut up. `gap`: ms since it was last looked at. Night is once the goods are under
   * the counter; morning is when they start out again, so they rise full. True on the frame it restocks. */
  clock(closing: Closing, gap: number) {
    const stowed = closing.done("goods") === 1;
    const morning = gap > AWAY_MS || (this.night && !stowed);
    if (morning && (gap > AWAY_MS || this.seen === undefined)) this.restock(); // else tick() has it
    if (stowed) this.night = true;
    return morning;
  }
  /** True once after anything changed. */
  redraw() {
    const was = this.dirty;
    this.dirty = false;
    return was;
  }
}

/** The one stall's stock. */
export const corrinStock = new Stock("stall");

/** Where each tag stands on the stall: before its goods, the bow's beside it on the post. */
const TAGS: Record<Item, readonly [number, number, number]> = {
  mat_leather: [-1.08, 1.04, 0.9], cons_bandage: [-0.42, 1.04, 0.9], mat_fibre: [0.14, 1.04, 0.9], wpn_stone_pick: [1.02, 1.04, 0.9], wpn_hunting_bow: [-1.52, 1.5, 1.02],
};
export const TAG = { w: 0.52, h: 0.39 } as const;

/** The tags, as corners of the village's signs mesh. `uv` is the painted tag (left, bottom, width, height). */
export function buildTags(uv: readonly [number, number, number, number], on: Matrix4, closing: Closing, stock: Stock = corrinStock) {
  const quad = new PlaneGeometry(TAG.w, TAG.h).toNonIndexed(), spot = quad.getAttribute("position"), tex = quad.getAttribute("uv");
  const corners = ITEMS.length * spot.count;
  const geo = new BufferGeometry();
  geo.setAttribute("position", new Float32BufferAttribute(new Float32Array(corners * 3), 3));
  geo.setAttribute("normal", new Float32BufferAttribute(new Float32Array(corners * 3), 3));
  geo.setAttribute("color", new Float32BufferAttribute(new Float32Array(corners * 3).fill(1), 3));
  geo.setAttribute("uv", new Float32BufferAttribute(ITEMS.flatMap(() => Array.from({ length: spot.count }, (_, k) => [uv[0] + tex.getX(k) * uv[2], uv[1] + tex.getY(k) * uv[3]])).flat(), 2));
  const p = new Vector3(), face = new Vector3(0, 0, 1).applyMatrix3(new Matrix3().setFromMatrix4(on));
  const pose = (at: BufferAttribute, nor: BufferAttribute, first: number) => {
    let i = first;
    for (const item of ITEMS) {
      const out = stock.left[item] === 0 && closing.done("goods") === 0, [x, y, z] = TAGS[item];
      for (let k = 0; k < spot.count; k++, i++) {
        p.set(x, y, z);
        if (out) p.set(x + spot.getX(k), y + spot.getY(k), z);
        p.applyMatrix4(on);
        at.setXYZ(i, p.x, p.y, p.z);
        nor.setXYZ(i, face.x, face.y, face.z);
      }
    }
    for (const a of [at, nor]) { a.addUpdateRange(first * 3, corners * 3); a.needsUpdate = true; }
  };
  pose(geo.getAttribute("position") as BufferAttribute, geo.getAttribute("normal") as BufferAttribute, 0);
  return { geo, corners, pose };
}

/** The chalkboard's faces, in the order they are painted: nothing to tell, each thing he lays out, and today's want. */
export const BOARD_FACES: readonly (Item | "want" | null)[] = [null, ...ITEMS, "want"];
/** Where it hangs on the stall, clear of the right-hand post, and its size. */
export const BOARD = { x: 2.05, y: 1.4, z: 0.92, w: 0.98, h: 0.74 } as const;

/** The recipe slate stands as the low boards do, facing the lane in front of the counter's left end. */
export const recipeBoards = (stall: Matrix4) => backToBack(stall, -1.4, 0.46, 2.2, -0.2, 1.2, 0.015);

/** The chalkboard, as corners of the village's signs mesh: two cords and a back, then one face per entry of
 * BOARD_FACES, all but the matching one folded away. `uv` is the painted strip, `dot` a plain white texel. */
export function buildBoard(uv: readonly [number, number, number, number], dot: readonly [number, number], on: Matrix4, stock: Stock = corrinStock, hung = true, slate = false) {
  const faces = slate ? [null, null] : BOARD_FACES; // the slate has two: before and after his fibre is bought
  const quad = new PlaneGeometry(1, 1).toNonIndexed(), spot = quad.getAttribute("position"), tex = quad.getAttribute("uv");
  const face = new Vector3(0, 0, 1).applyMatrix3(new Matrix3().setFromMatrix4(on)), p = new Vector3();
  const position: number[] = [], normal: number[] = [], color: number[] = [], uvs: number[] = [];
  const add = (x: number, y: number, z: number, w: number, h: number, rgb: readonly [number, number, number], side = 1) => {
    for (let k = 0; k < spot.count; k++) {
      p.set(x + spot.getX(k) * w * side, y + spot.getY(k) * h, z).applyMatrix4(on);
      position.push(p.x, p.y, p.z);
      normal.push(face.x * side, face.y * side, face.z * side);
      color.push(...rgb);
      uvs.push(dot[0], dot[1]);
    }
  };
  const top = BOARD.y + BOARD.h / 2;
  for (const side of hung ? [1, -1] : []) {
    for (const dx of [-0.3, 0.3]) add(BOARD.x + dx, top + 0.11, BOARD.z, 0.025, 0.22, [0.12, 0.08, 0.05], side);
    add(1.98, top + 0.23, BOARD.z, 1.12, 0.06, [0.14, 0.09, 0.05], side); // the arm they hang from, out of the post
  }
  add(BOARD.x, BOARD.y, BOARD.z - 0.01, BOARD.w, BOARD.h, [0.16, 0.1, 0.06], -1);
  const fixed = position.length / 3;
  faces.forEach((_, f) => {
    add(BOARD.x, BOARD.y, BOARD.z, BOARD.w, BOARD.h, [1, 1, 1]);
    for (let k = 0; k < spot.count; k++) {
      const i = (fixed + f * spot.count + k) * 2;
      uvs[i] = uv[0] + ((f + tex.getX(k)) * uv[2]) / faces.length;
      uvs[i + 1] = uv[1] + tex.getY(k) * uv[3];
    }
  });
  const geo = new BufferGeometry();
  geo.setAttribute("position", new Float32BufferAttribute(position, 3));
  geo.setAttribute("normal", new Float32BufferAttribute(normal, 3));
  geo.setAttribute("color", new Float32BufferAttribute(color, 3));
  geo.setAttribute("uv", new Float32BufferAttribute(uvs, 2));
  const pose = (at: BufferAttribute, nor: BufferAttribute, first: number) => {
    stock.sync();
    const want = slate ? (stock.left.mat_fibre < STOCK.mat_fibre ? 1 : 0) : BOARD_FACES.indexOf(stock.latest() ?? (stock.wantOpen() ? "want" : null));
    let i = first + fixed;
    faces.forEach((_, f) => {
      for (let k = 0; k < spot.count; k++, i++) {
        p.set(BOARD.x, BOARD.y, BOARD.z);
        if (f === want) p.set(BOARD.x + spot.getX(k) * BOARD.w, BOARD.y + spot.getY(k) * BOARD.h, BOARD.z);
        p.applyMatrix4(on);
        at.setXYZ(i, p.x, p.y, p.z);
        nor.setXYZ(i, face.x, face.y, face.z);
      }
    });
    for (const a of [at, nor]) { a.addUpdateRange((first + fixed) * 3, (i - first - fixed) * 3); a.needsUpdate = true; }
  };
  pose(geo.getAttribute("position") as BufferAttribute, geo.getAttribute("normal") as BufferAttribute, 0);
  return { geo, corners: position.length / 3, fixed, pose };
}

/** Two boards back to back, as frames to hand to buildBoard: centred at x,y,z of `on`, turned by yaw. */
const backToBack = (on: Matrix4, x: number, y: number, z: number, yaw: number, size: number, gap: number) => [0, Math.PI].map((turn) =>
  on.clone()
    .multiply(new Matrix4().makeTranslation(x, y, z))
    .multiply(new Matrix4().makeRotationY(yaw + turn))
    .multiply(new Matrix4().makeScale(size, size, size))
    .multiply(new Matrix4().makeTranslation(-BOARD.x, -BOARD.y, gap / size - BOARD.z)));
/** The same words under the MARKET signpost's plank, either side of the post, for those coming from the noticeboard. */
export const postBoards = (post: Matrix4) => backToBack(post, 0, 0.75, 0, 0, 1.2, 0.125);
/** And on the ground past the stall's right post, turned to those coming from that side. */
export const groundBoards = (stall: Matrix4) => backToBack(stall, 3.05, 0.46, 1.2, 0.95, 1.2, 0.015);
