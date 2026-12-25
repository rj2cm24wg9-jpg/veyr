import { BoxGeometry, CylinderGeometry, Euler, IcosahedronGeometry, Matrix4, RingGeometry, TorusGeometry, type BufferGeometry, type Object3D, type Vector3 } from "three";
import { boxUV } from "../engine/kit.ts";
import { rng } from "../engine/noise.ts";
import type { PlayerState } from "../play/env.ts";
import { find, floats, lay, type Piece } from "./camp-moving.ts";
import type { Ctx, Frame, put as Put } from "./props.ts";
import type { ZoneInteract } from "./zone.ts";

/**
 * What these five live on: the road's tolls. An iron-bound coffer, and a table where the day's takings are counted.
 *
 * Draws: none of their own. Wood, iron, cloth and the candle's flame all join meshes the camp has already.
 */
const OAK = 0x9a7a62, IRON = 0x5a5550, GOLD = 0xd8a840, HALF = 0.36;
export const COFFER = { width: 1.1, depth: 0.72, side: 0.5, arch: 0.27 };

/** Half a drum lying along x, flat side down: a lid, or, thin, the iron that goes over one. */
const arch = (radius: number, long: number) => new CylinderGeometry(radius, radius, long, 10, 1, false, 0, Math.PI).rotateZ(Math.PI / 2).scale(1, COFFER.arch / HALF, 1);

/** `f` looks out from its lock. */
export function banditCoffer(put: typeof Put, ctx: Ctx, f: Frame) {
  const { width: w, depth: d, side: h, arch: up } = COFFER;
  put(ctx, "planksDark", boxUV(w, h, d, 1, 1), f, 0, 0.06 + h / 2, 0, 0, 0, 0, OAK);
  put(ctx, "planksDark", arch(HALF, w), f, 0, 0.06 + h, 0, 0, 0, 0, 0xa88a70);
  for (const s of [-1, 1]) put(ctx, "planksDark", new BoxGeometry(0.16, 0.08, d - 0.06), f, s * (w / 2 - 0.14), 0.04, 0, 0, 0, 0, 0x6a5444); // feet
  // the iron: a band round the foot, one under the lid, and three straps up the front and over
  for (const y of [0.1, 0.06 + h - 0.03]) put(ctx, "metal", new BoxGeometry(w + 0.03, 0.06, d + 0.03), f, 0, y, 0, 0, 0, 0, IRON, false);
  for (const x of [-0.42, 0, 0.42]) {
    put(ctx, "metal", new BoxGeometry(0.085, h, d + 0.045), f, x, 0.06 + h / 2, 0, 0, 0, 0, IRON, false);
    put(ctx, "metal", arch(HALF + 0.022, 0.085), f, x, 0.06 + h, 0, 0, 0, 0, IRON, false);
    for (const y of [0.22, 0.38]) put(ctx, "metal", new IcosahedronGeometry(0.02, 0), f, x, y, d / 2 + 0.028, 0, 0, 0, 0x8a8478, false); // rivets
  }
  // hasp and padlock, and a ring at each end to carry it by
  put(ctx, "metal", new BoxGeometry(0.13, 0.17, 0.03), f, 0, 0.06 + h, d / 2 + 0.035, 0, 0, 0, 0x77716a, false);
  put(ctx, "metal", new TorusGeometry(0.05, 0.014, 5, 8, Math.PI), f, 0, 0.44, d / 2 + 0.06, 0, 0, 0, 0x8a8478, false);
  put(ctx, "metal", new BoxGeometry(0.15, 0.13, 0.055), f, 0, 0.385, d / 2 + 0.06, 0, 0, 0, 0x8c7440, false);
  for (const s of [-1, 1]) put(ctx, "metal", new TorusGeometry(0.075, 0.014, 5, 10), f, s * (w / 2 + 0.03), 0.33, 0, 0, Math.PI / 2, 0, IRON, false);
  return 0.06 + h + up;
}

const TOP = 0.74;
/** The board's four fives. The bandits had got half way when you came. */
export const TOLL = {
  carts: 20,
  counted: 10,
  coins: 3, // a cart
  twice: 12, // the stroke, of those still to go up, for the cart that paid two tolls (bandit-cart.ts)
  hop: 0.45, // seconds a coin is in the air
  safe: 14, // no counting with a bandit on his feet this near, as at the fire
  won: 1.2, // seconds with none of them on his feet before the camp is called yours
  camp: 45, // how far from the table one of them still counts
  gone: 30, // and only when you are this far off do bandits who are back heap the table again
};
export const BOARD = { x: -1.16, y: 1, z: 0.12, wide: 0.78, tall: 0.7 };
const UP = 0.12; // how high a coin hops

type Pose = [x: number, y: number, z: number, rx: number, ry: number, rz: number];
/**
 * The table, and the counting of it. Win the camp and each press counts one cart: its coins go from the heap to the
 * stacks and its stroke goes up on the board, till the heap is gone and four fives stand full. When bandits hold the camp
 * again and you are well away, there is a new heap.
 *
 * One of the twenty is the cart they kept. Whoever has seen what is daubed on it can find its stroke, and rings it.
 *
 * It pays nothing, and nothing is sent or saved: each player counts for himself.
 *
 * `f` looks out across the table at whoever must pay. The collider for it: 1.5 by 0.72.
 */
export function buildTollTable(
  put: typeof Put, ctx: Ctx, f: Frame,
  env: { players: () => PlayerState[]; say: (s: string) => void; audio: { clack(): void; bell(vol?: number, base?: number): void } },
  /** a bandit is, or for all we know may be, on his feet within `r` of a place */
  foe: (at: Vector3, r: number) => boolean,
  /** the same, but only one we have seen */
  back: (at: Vector3, r: number) => boolean,
  /** he has seen the two marks on the cart */
  marks: () => boolean = () => false,
  /** he has something else to do here first (bandit-search.ts) */
  busy: () => boolean = () => false,
) {
  const r = rng(77);
  for (const [z, x, tone] of [[-0.24, 0.03, 0xa08468], [0, -0.05, 0x8e7258], [0.24, 0.02, 0xa88c70]] as const) put(ctx, "planks", boxUV(1.5, 0.05, 0.225, 1, 1), f, x, TOP - 0.025, z, 0, (r() - 0.5) * 0.02, 0, tone);
  for (const s of [-1, 1]) {
    for (const lean of [-1, 1]) put(ctx, "bark", new CylinderGeometry(0.03, 0.036, 0.86, 6), f, s * 0.55, TOP / 2 - 0.02, 0, lean * 0.62, 0, 0, 0x6a5644);
    put(ctx, "bark", new CylinderGeometry(0.03, 0.03, 0.62, 5).rotateX(Math.PI / 2), f, s * 0.55, TOP - 0.075, 0, 0, 0, 0, 0x5c4a3a, false);
  }
  put(ctx, "bark", new CylinderGeometry(0.2, 0.22, 0.42, 9), f, 0.15, 0.21, -0.72, 0, 0, 0, 0x7a6450); // the counter's stump

  /** Something that will move: from one pose to another, or, with no first pose, out of a single point. */
  const moves = (key: "metal" | "flat", make: () => BufferGeometry, from: Pose | { x: number; y: number }, to: Pose, color: number): Piece => {
    const end = make().applyMatrix4(new Matrix4().makeRotationFromEuler(new Euler(to[3], to[4], to[5])).setPosition(to[0], to[1], to[2])).applyMatrix4(f.m);
    const g = make();
    if (!Array.isArray(from)) {
      const p = g.getAttribute("position");
      for (let i = 0; i < p.count; i++) p.setXYZ(i, from.x, from.y, 0);
    }
    const [x, y, z, rx, ry, rz] = Array.isArray(from) ? from : to;
    put(ctx, key, g, f, x, y, z, rx, ry, rz, color, false);
    return { key, from: floats(g, "position"), to: floats(end, "position"), before: floats(g, "normal"), after: floats(end, "normal") };
  };

  // what they had counted: stacks in a row
  for (let k = 0; k < 6; k++) {
    const tall = 0.05 + ((k * 5) % 7) * 0.016;
    put(ctx, "metal", new CylinderGeometry(0.042, 0.042, tall, 8), f, 0.56 - k * 0.105, TOP + tall / 2, 0.18 + (r() - 0.5) * 0.03, 0, r() * 6, 0, r() < 0.3 ? 0xb8bcc0 : GOLD, false);
  }
  // the heap still to do, a cart's coins at a time from the top of it; each goes to the end of the row
  const left = TOLL.carts - TOLL.counted, last = left * TOLL.coins - 1, coins: Piece[] = [], strokes: Piece[] = [];
  for (let k = 0; k <= last; k++) {
    const q = k * 2.39996, far = Math.sqrt(k / last), tip = (1 - far * 0.8) * 0.7, high = k % (TOLL.coins * 2);
    coins.push(moves("metal", () => new CylinderGeometry(0.042, 0.042, 0.014, 7),
      [-0.38 + Math.cos(q) * far * 0.2, TOP + 0.008 + (1 - far) * 0.085, -0.07 + Math.sin(q) * far * 0.14, Math.sin(q) * tip + (r() - 0.5) * 0.3 * (1 - far), 0, -Math.cos(q) * tip],
      [-0.09 - Math.floor(k / (TOLL.coins * 2)) * 0.115 + (r() - 0.5) * 0.008, TOP + 0.007 + high * 0.014, 0.18 + (r() - 0.5) * 0.008, 0, r() * 6, 0], r() < 0.2 ? 0xb8bcc0 : GOLD));
  }
  // somebody's purse, cut from its strings, and the candle it was counted by
  put(ctx, "flat", new IcosahedronGeometry(0.1, 1).scale(1.15, 0.7, 0.9), f, 0.36, TOP + 0.06, -0.14, 0, 0.5, 0, 0x6e3528);
  put(ctx, "flat", new CylinderGeometry(0.055, 0.03, 0.07, 7), f, 0.47, TOP + 0.075, -0.17, 0, 0, -1.2, 0x7d4030, false);
  put(ctx, "flat", new CylinderGeometry(0.03, 0.036, 0.12, 7), f, 0.02, TOP + 0.06, -0.16, 0, 0, 0, 0xd8ccb0, false);
  put(ctx, "ember", new IcosahedronGeometry(0.02, 0).scale(0.8, 1.9, 0.8), f, 0.02, TOP + 0.155, -0.16, 0, 0, 0, 0xffffff, false);
  const flame = f.at(0.02, TOP + 0.17, -0.16);
  ctx.glows.push({ x: flame.x, y: flame.y, z: flame.z, size: 1.7, color: 0xffa040 });
  // the tally of carts, chalked in fives on a board between two posts at the table's end: to the left of whoever counts,
  // since his own back hides what is before him and a phone has its buttons on the right
  const { x: bx, y: by, z: bz } = BOARD, lean = -0.1;
  for (const s of [-1, 1]) put(ctx, "bark", new CylinderGeometry(0.028, 0.036, 1.42, 6), f, bx + s * 0.33, 0.69, bz - 0.05, 0, 0, s * 0.03, 0x6a5644);
  put(ctx, "planksDark", boxUV(BOARD.wide, BOARD.tall, 0.035, 1, 1), f, bx, by, bz, lean, 0, 0.02, 0x54463c);
  for (let n = 0; n < TOLL.carts; n++) {
    const five = Math.floor(n / 5), nth = n % 5, across = nth === 4;
    const x = (five % 2 ? 0.185 : -0.185) + (across ? 0 : nth * 0.068 - 0.102), y = five < 2 ? 0.16 : -0.16;
    const long = across ? 0.32 : 0.2 + r() * 0.03, roll = across ? 1.05 : (r() - 0.5) * 0.12;
    const stroke = () => new BoxGeometry(0.021, long, 0.006).rotateZ(roll);
    const pose: Pose = [bx + x, by + y * Math.cos(lean), bz + 0.022 + y * Math.sin(lean), lean, 0, 0];
    if (n < TOLL.counted) put(ctx, "flat", stroke(), f, ...pose, 0xd8d0be, false);
    else strokes.push(moves("flat", stroke, { x: -Math.sin(roll) * long / 2, y: Math.cos(roll) * long / 2 }, pose, 0xd8d0be));
  }

  // a ring of red chalk about one of them, drawn when it is found
  const odd = { x: bx + ((TOLL.twice / 5 | 0) % 2 ? 0.185 : -0.185) + (TOLL.twice % 5) * 0.068 - 0.102, y: TOLL.twice < 10 ? 0.16 : -0.16 };
  const ring = moves("flat", () => new RingGeometry(0.066, 0.086, 11, 1).scale(0.72, 1.9, 1).rotateZ(-0.08), { x: 0, y: 0 }, [odd.x, by + odd.y * Math.cos(lean), bz + 0.027 + odd.y * Math.sin(lean), lean, 0, 0], 0xb8482c);

  const mid = f.at(0, 0, 0), stand = f.at(0, 0, 0.9), pieces = [...coins, ...strokes, ring];
  let rung = -1; // seconds since that
  let found: Object3D | null = null, ready = false, count = 0, told = false, held = false, quiet = 0;
  const since: number[] = []; // seconds since each cart was counted
  const me = () => env.players()[0] as (PlayerState & { regenT?: number }) | undefined;
  const may = () => {
    const p = me();
    return !!p && !p.dead && ready && !busy() && (count < left || (marks() && rung < 0)) && !((p.regenT ?? 0) > 0) && !foe(mid, TOLL.safe);
  };

  const interact: ZoneInteract = {
    x: stand.x, z: stand.z, r: 1.9,
    label: () => (!may() ? null : count < left ? `Count the tolls: ${TOLL.counted + count} of ${TOLL.carts}` : "Find that cart on the tally"),
    act() {
      if (!may()) return;
      const p = me()!;
      p.yaw = Math.atan2(mid.x - p.x, mid.z - p.z);
      env.audio.clack();
      if (count === left) {
        rung = 0;
        env.say("Paid twice, counted once. Now cut their line, back at the bell.");
        return;
      }
      since[count++] = 0;
      if (!told) env.say("A stroke for every cart they stopped.");
      told = true;
      if (count < left) return;
      env.say(marks() ? "Twenty carts. One of them bore two marks." : "Twenty carts. Wheel marks lead off to one they kept.");
      env.audio.bell(0.08, 784);
    },
  };

  return {
    interact,
    get count() { return TOLL.counted + count; },
    /** Every cart is counted, and the bandits are not back. */
    get done() { return count === left; },
    tend(root: Object3D, dt: number) {
      if (found !== root) {
        found = root;
        ready = find(root, pieces);
      }
      const p = me();
      // the last of them is down: what there is to do next
      if (back(mid, TOLL.camp)) {
        held = true;
        quiet = 0;
      } else if (held && !foe(mid, TOLL.camp) && (quiet += dt) > TOLL.won) {
        held = false;
        if (!count && p && !p.dead && Math.hypot(p.x - mid.x, p.z - mid.z) < TOLL.gone) env.say("The camp is yours. Their takings lie on the table.");
      }
      if (count && p && Math.hypot(p.x - mid.x, p.z - mid.z) > TOLL.gone && back(mid, TOLL.safe)) {
        for (const piece of pieces) lay(piece, 0, 0);
        since.length = count = 0;
        rung = -1;
        told = false;
      }
      if (rung >= 0 && rung < TOLL.hop) lay(ring, Math.min(1, (rung += dt) / TOLL.hop), 0);
      for (let c = 0; c < since.length; c++) {
        const was = since[c], end = TOLL.hop * 1.5;
        if (was >= end) continue;
        const now = (since[c] = Math.min(end, was + dt));
        // one after another off the heap, and the stroke as the last comes down
        for (let j = 0; j < TOLL.coins; j++) {
          const k = Math.min(1, Math.max(0, now / TOLL.hop - (j / TOLL.coins) * 0.5));
          lay(coins[c * TOLL.coins + j], k * k * (3 - 2 * k), UP);
        }
        lay(strokes[c], Math.max(0, now / end - 0.6) / 0.4, 0);
      }
    },
  };
}
