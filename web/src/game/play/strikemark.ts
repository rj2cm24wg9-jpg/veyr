import type { Decal, DecalPool } from "../engine/fx";
import { addShove, BOSS_TAKES, onMark, shove, travel, type Mark, type XZ } from "../systems/combat/body.ts";

/** How long (s) a spent mark takes to fade off the ground. */
const FADE = 0.14;

/**
 * BODY-01: the ground a blow is landing on. Set the moment a wind-up ends, it stays where it was set while the attacker
 * moves, is what decides who is struck, and stays drawn (bright) until the blow is spent. Puppets set it from the same
 * state change, so every player sees the ground the runner judges by.
 */
export class StrikeMark {
  at: Mark | null = null;
  private decal: Decal | null = null;
  private left = 0;
  private y = 0;
  private color = 0;
  private pool: DecalPool;
  constructor(pool: DecalPool) { this.pool = pool; }

  set(mark: Mark, y: number, color: number, seconds: number) {
    this.at = mark;
    this.y = y;
    this.color = color;
    this.left = seconds;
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
    if (this.left <= -FADE) this.clear();
    else this.draw();
  }
  clear() {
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
