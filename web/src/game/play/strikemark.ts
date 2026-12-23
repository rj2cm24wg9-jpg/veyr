import type { Decal, DecalPool } from "../engine/fx";
import { addShove, BOSS_TAKES, onMark, shove, travel, type Mark, type XZ } from "../systems/combat/body.ts";

/** How long (s) a spent mark takes to fade off the ground. */
const FADE = 0.14;
/** How far (m) ahead of its own middle a running body breaks the ground. */
const LEADS = 0.3;
/** A swing shorter than this (m) does not reach the ground hard enough to score it. */
const SCORES = 2.4;

/** Scars are only a picture: a pool without them judges blows just the same. */
type Pool = Pick<DecalPool, "get" | "release"> & { scars?: DecalPool["scars"] };

/**
 * BODY-01: the ground a blow is landing on. Set the moment a wind-up ends, it stays where it was set while the attacker
 * moves, is what decides who is struck, and stays drawn (bright) until the blow is spent. Puppets set it from the same
 * state change, so every player sees the ground the runner judges by.
 *
 * BODY-02: a blow that lands also breaks that ground (engine/scars.ts). A charge tears it up as the body runs; a slam or
 * a great swing leaves its scar when it lands, and none if the attacker was stopped before that.
 */
export class StrikeMark {
  at: Mark | null = null;
  private decal: Decal | null = null;
  private left = 0;
  private y = 0;
  private color = 0;
  private total = 0;
  private due = false;
  private furrow = 0;
  private body: XZ | null = null;
  private pool: Pool;
  constructor(pool: Pool) { this.pool = pool; }

  /** `body` is whoever runs down a lane: the furrow keeps pace with it, and ends where it is stopped. */
  set(mark: Mark, y: number, color: number, seconds: number, body: XZ | null = null) {
    if (this.at) this.clear();
    this.at = mark;
    this.y = y;
    this.color = color;
    this.left = this.total = seconds;
    this.due = mark.shape === 0 || (mark.shape === 1 && mark.size >= SCORES);
    this.furrow = mark.shape === 2 && !mark.thrust ? this.pool.scars?.add(mark, y, color) ?? 0 : 0;
    this.body = body;
    this.decal ??= this.pool.get();
    this.draw();
  }
  has(p: XZ) {
    return !!this.at && onMark(this.at, p);
  }
  private draw() {
    const m = this.at;
    if (m) this.decal?.show(m.shape, m.x, this.y, m.z, m.yaw, m.size, 1, { half: m.half, w: m.width, color: this.color, alpha: Math.min(1, 1 + this.left / FADE), hot: 1 });
  }
  update(dt: number) {
    if (!this.decal) return;
    this.left -= dt;
    if (this.furrow) this.plough();
    if (this.left <= 0) this.land();
    if (this.left <= -FADE) this.clear();
    else this.draw();
  }
  private plough() {
    const m = this.at;
    if (!m) return;
    const b = this.body;
    const along = b ? (b.x - m.x) * Math.sin(m.yaw) + (b.z - m.z) * Math.cos(m.yaw) + LEADS : (1 - Math.max(0, this.left) / this.total) * m.size;
    this.pool.scars?.run(this.furrow, along / m.size);
  }
  private land() {
    if (this.due && this.at) this.pool.scars?.add(this.at, this.y, this.color);
    this.due = false;
  }
  clear() {
    // all but landed when the attack ended, it lands; broken off before that, it does not
    if (this.left <= this.total * 0.3) this.land();
    this.due = false;
    this.furrow = 0;
    this.body = null;
    this.at = null;
    this.pool.release(this.decal);
    this.decal = null;
  }
}

type Col = { resolve: (x: number, z: number, r: number) => XZ };
const OPEN = () => false;

/** Moves a boss's body in steps shorter than itself, so no charge passes through a wall. Says whether it struck one. */
export function carry(b: XZ, dx: number, dz: number, r: number, col: Col): boolean {
  const o = travel(b, dx, dz, r, { blocked: OPEN, resolve: (x, z, rr) => col.resolve(x, z, rr) });
  const bumped = Math.abs(o.x - b.x - dx) + Math.abs(o.z - b.z - dz) > 0.05;
  b.x = o.x;
  b.z = o.z;
  return bumped;
}

/** A blow rocks a boss back: a hand's breadth for a heavy one, barely for a light one. */
export function rock(b: XZ & { kx: number; kz: number }, from: XZ, heavy: boolean, fire: boolean) {
  const k = addShove({ x: b.kx, z: b.kz }, from, b, shove({ heavy, fire, takes: BOSS_TAKES }));
  b.kx = k.x;
  b.kz = k.z;
}
