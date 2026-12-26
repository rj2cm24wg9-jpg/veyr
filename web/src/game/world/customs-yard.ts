import { BoxGeometry, BufferGeometry, Euler, Float32BufferAttribute, Matrix4, RingGeometry, Vector3, type Object3D } from "three";
import { boxUV } from "../engine/kit.ts";
import type { PlayerState } from "../play/env.ts";
import { wheelTrack } from "./bandit-cart.ts";
import { find, floats, lay, type Piece } from "./camp-moving.ts";
import { CUSTOMS_GATE_MESH } from "./customs-gate-mesh.ts";
import { unpackMarket } from "./hearthfen-market.ts";
import type { Ctx, Frame, put as Put } from "./props.ts";
import type { ZoneInteract } from "./zone.ts";

/**
 * The customs yard off the Kingsroad, from outside (campaign chapter 4). Two families paid the bandits' toll, and only
 * one cart was kept: the other's ruts go on from the camp, through Harrenvale, and run in under a gate that has been
 * bricked up. The gate can be looked at, and there is no way in.
 *
 * Draws: none of its own. Nothing is given, sent or saved: each player sees for himself.
 */
export const YARD = {
  x: -113.5, z: 8.6, rot: Math.PI, // the middle of its front wall, in the Kingdom, facing the road
  half: 6.5, deep: 9, high: 3.1,
  hole: [-0.777, 1.428], // where customs_gate.py leaves a brick out
  near: 13, // where the ruts leave the road
  safe: 14, // no looking with a bandit on his feet this near
  drop: 0.6, // seconds a brick takes to fall
} as const;

/** The second cart's ruts, in the Kingdom: worn away between these stretches, and under the town's cobbles. */
export const TRAIL: readonly (readonly (readonly [number, number])[])[] = [
  [[85.4, -76.2], [81.5, -78.2], [75, -79.8], [66, -79.8]],
  [[53, -79], [47, -78.3], [42, -77.3]],
  [[29, -75], [23, -73.7], [18, -72]],
  [[7, -67.8], [2.2, -64.8], [0.6, -60], [0.4, -53]],
  [[-51, 0], [-61, -0.4]],
  [[-75, 0.3], [-87, 0.7]],
  [[-98, -0.7], [-105, -0.7], [-110.2, 1], [-113, 4.6], [-113.5, 8.45]],
];
const START = { x: 82.6, z: -77.6 };

/** Whether a field's crop must keep off a place: the yard, and the ground before its gate. */
export const inYard = (x: number, z: number) => Math.abs(x - YARD.x) < YARD.half + 0.8 && z > 2 && z < YARD.z + YARD.deep + 0.8;

type Env = { players: () => PlayerState[]; say: (s: string) => void; audio: { thud(): void; step(surface: "dirt"): void } };

/** `f` is the middle of the front wall, on the ground, +z to the road; `flat` a frame that changes nothing; `ox` where the Kingdom starts. */
export function buildCustomsYard(put: typeof Put, ctx: Ctx, f: Frame, flat: Frame, ox: number, env: Env,
  /** as the camp's fire knows them: whether a bandit is, or may be, and whether one we have seen is, on his feet near a place */
  foe: (at: Vector3, r: number) => boolean, seen: (at: Vector3, r: number) => boolean) {
  const { half, deep, high } = YARD, STONE = 0xc4baa8, CAP = 0xb0a694;
  const stone = (w: number, h: number, d: number, x: number, y: number, z: number, color = STONE, ry = 0) => put(ctx, "stone", boxUV(w, h, d, 2, 1), f, x, y, z, 0, ry, 0, color);
  put(ctx, "flat", unpackMarket(CUSTOMS_GATE_MESH), f, 0, 0, 0);

  // the walls: down past any dip in the ground, coping stones along the front with some of them gone
  const tall = high + 0.8, mid = high / 2 - 0.4;
  for (const s of [-1, 1]) {
    stone(half - 2.5, tall, 0.55, s * (half + 2.5) / 2, mid, -0.32);
    stone(0.55, tall, deep, s * (half - 0.27), mid, -deep / 2 - 0.1);
    stone(0.72, 0.18, deep, s * (half - 0.27), high + 0.08, -deep / 2 - 0.1, CAP);
    stone(0.95, tall + 0.35, 0.95, s * (half - 0.2), mid + 0.17, -0.3);
    stone(1.15, 0.2, 1.15, s * (half - 0.2), high + 0.44, -0.3, CAP);
    for (let i = 0; i < 3; i++) if (s > 0 || i !== 1) stone(1.04, 0.2, 0.76, s * (3.15 + i * 1.1), high + 0.09 + 0.015 * i, -0.32, CAP, 0.02 * (i - 1));
  }
  stone(half * 2, tall, 0.55, 0, mid, -deep + 0.1);
  stone(half * 2, 0.18, 0.72, 0, high + 0.08, -deep + 0.1, CAP);

  // the old weighing house, blind behind them
  const H = { x: -3, z: -5.6, w: 5.4, d: 4.6, top: 4.7, rise: 2.3 }, pitch = Math.atan2(H.rise, H.d / 2), slope = Math.hypot(H.rise, H.d / 2) + 0.45;
  stone(H.w, H.top + 0.6, H.d, H.x, H.top / 2 - 0.3, H.z, 0xb6ad9c);
  for (const s of [-1, 1]) {
    const run = slope / 2 - 0.05;
    put(ctx, "shingle", boxUV(H.w + 0.7, 0.16, slope, 2, 2), f, H.x, H.top + H.rise - Math.sin(pitch) * run + 0.08, H.z + s * Math.cos(pitch) * run, s * pitch, 0, 0, 0xa8a49c);
    const g = new BufferGeometry(), a = H.d / 2;
    g.setAttribute("position", new Float32BufferAttribute([0, 0, s * a, 0, 0, -s * a, 0, H.rise, 0], 3));
    g.setAttribute("uv", new Float32BufferAttribute([0, 0, H.d / 2, 0, H.d / 4, H.rise], 2));
    g.setIndex([0, 1, 2]);
    g.computeVertexNormals();
    put(ctx, "stone", g, f, H.x + (s * H.w) / 2, H.top, H.z, 0, 0, 0, 0xb6ad9c);
  }
  // its one window over the wall, boarded across
  const front = H.z + H.d / 2;
  put(ctx, "flat", new BoxGeometry(1.3, 0.95, 0.06), f, H.x, 3.95, front + 0.01, 0, 0, 0, 0x17130f, false);
  for (const [y, turn] of [[3.7, 0.06], [3.98, -0.09], [4.24, 0.04]]) put(ctx, "planksDark", boxUV(1.62, 0.17, 0.05, 1, 1), f, H.x, y, front + 0.07, 0, 0, turn, 0xa08a70, false);
  // nobody gets in: the whole of it is solid, walls, house and all
  const heart = f.at(0, 0, -deep / 2);
  ctx.col.box(heart.x, heart.z, half * 2 + 0.6, deep + 0.7, f.rot);
  const leaf = f.at(-4.1, 0, 0.5);
  ctx.col.box(leaf.x, leaf.z, 1.6, 0.8, f.rot);
  const pin = f.at(2.42, 0, 0.35);
  ctx.col.box(pin.x, pin.z, 1.6, 0.5, f.rot);

  // the road's toll mark, daubed on the new bricks: a ring with a T in it, as on the cart and the receipts
  const [hx, hy] = YARD.hole;
  for (const g of [new RingGeometry(0.21, 0.265, 20), new BoxGeometry(0.24, 0.055, 0.012).translate(0, 0.075, 0), new BoxGeometry(0.055, 0.21, 0.012).translate(0, -0.04, 0)])
    put(ctx, "flat", g, f, hx + 0.06, hy + 0.45, 0.137, 0, 0, 0.08, 0xd2bd94, false);

  // the loose brick, in its place and where it comes to lie
  const block = () => new BoxGeometry(0.49, 0.195, 0.15), lies = f.at(hx - 0.22, 0, 0.72);
  const end = block().applyMatrix4(new Matrix4().makeRotationFromEuler(new Euler(0.12, 0.6, 0.05)).setPosition(hx - 0.22, ctx.h(lies.x, lies.z) - f.y + 0.09, 0.72)).applyMatrix4(f.m);
  const loose = block();
  put(ctx, "flat", loose, f, hx, hy, 0.035, 0, 0, 0.03, 0x80503a, false);
  const brick: Piece = { key: "flat", from: floats(loose, "position"), to: floats(end, "position"), before: floats(loose, "normal"), after: floats(end, "normal") };

  for (const way of TRAIL) wheelTrack(put, ctx, flat, way.map(([x, z]) => [ox + x, z] as const));

  const gate = f.at(0, 0, 0), stand = f.at(-0.1, 0, 1.5);
  let found: Object3D | null = null, ready = false, off = -1, came = false, told = false;
  const me = () => env.players()[0] as (PlayerState & { regenT?: number }) | undefined;
  const free = (x: number, z: number, threat: typeof foe) => {
    const p = me();
    return !!p && !p.dead && !((p.regenT ?? 0) > 0) && !threat(new Vector3(x, 0, z), YARD.safe);
  };

  const track: ZoneInteract = {
    x: ox + START.x, z: START.z, r: 2,
    label: () => (told || !free(track.x, track.z, foe) ? null : "Look at the second track"),
    act() {
      if (!track.label()) return;
      told = true;
      env.audio.step("dirt");
      env.say("A second cart did not stop here. It went west, through Harrenvale to the Kingsroad.");
    },
  };
  const look: ZoneInteract = {
    x: stand.x, z: stand.z, r: 2.1,
    label: () => (!ready || !free(stand.x, stand.z, seen) ? null : off < 0 ? "Look at the bricked gate" : off < YARD.drop ? null : "Look through the gap"),
    act() {
      const what = look.label();
      if (!what) return;
      if (off >= 0) return env.say("Too dark to see. There is no way in here.");
      off = 0;
      env.say("Two families paid, but only one cart was recorded. The other's ruts run in under the bricks.");
    },
  };

  return {
    interacts: [track, look],
    tend(root: Object3D, dt: number) {
      if (found !== root) {
        found = root;
        ready = find(root, [brick]);
        if (off >= 0) off = 0;
      }
      const p = me();
      if (!came && off < 0 && p && !p.dead && Math.hypot(p.x - gate.x, p.z - gate.z) < YARD.near) {
        came = true;
        env.say("The ruts leave the road here, and run up to a bricked gate.");
      }
      if (off < 0 || off >= YARD.drop) return;
      off = Math.min(YARD.drop, off + dt);
      const k = off / YARD.drop;
      lay(brick, k * k, 0.12);
      if (off === YARD.drop) env.audio.thud();
    },
  };
}
