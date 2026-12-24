import { BoxGeometry, CatmullRomCurve3, Color, TorusGeometry, Vector3, type Object3D } from "three";
import { boxUV } from "../engine/kit.ts";
import { rng } from "../engine/noise.ts";
import type { PlayerState } from "../play/env.ts";
import { sheet } from "./bandit-tent.ts";
import { find, floats, lay, type Piece } from "./camp-moving.ts";
import type { Ctx, Frame, put as Put } from "./props.ts";
import type { ZoneInteract } from "./zone.ts";

/**
 * The one cart the bandits kept. Its wheels have left their marks from the toll table to where it stands, and under the
 * hide on its tail the road's toll is daubed: twice. On the bandits' own tally it is one stroke (bandit-toll.ts).
 *
 * Draws: none of its own. Nothing is sent or saved: each player sees for himself.
 */
export const CART = {
  axle: 0.78, // from the middle to either wheel, as props.ts builds it
  tail: -1.1,
  slip: 0.7, // seconds the hide takes to fall
  safe: 14, // no looking with a bandit on his feet this near, as at the table
  gone: 30, // and only with you this far off do bandits who are back cover it again
};

/**
 * Two ruts worn into the ground along `path` (world x and z), as wide apart as a cart's wheels. Bare earth, broken where
 * the ground was hard, and flat: it takes the light just as the grass about it does.
 */
export function wheelTrack(put: typeof Put, ctx: Ctx, flat: Frame, path: readonly (readonly [number, number])[]) {
  const line = new CatmullRomCurve3(path.map(([x, z]) => new Vector3(x, 0, z)), false, "centripetal"), long = line.getLength(), r = rng(4004);
  const deep = new Color(0x3a2f1c), edge = new Color(0x5a5230), out = new Color(), ACROSS = [-1, -0.45, 0.4, 1], UP = [-0.012, 0.02, 0.02, -0.012];
  for (const s of [-1, 1]) for (let from = r() * 0.4; from < long - 0.6;) {
    const to = Math.min(long, from + 1.4 + r() * 2.6), n = Math.max(3, Math.round((to - from) / 0.45)), ragged = Array.from({ length: (n + 1) * 4 }, () => (r() - 0.5) * 0.055);
    const start = from;
    const g = sheet((i, j) => {
      const u = (start + ((to - start) * i) / n) / long, at = line.getPointAt(u), go = line.getTangentAt(u);
      const wide = 0.115 * Math.min(1, 0.12 + Math.sin((i / n) * Math.PI) * 2.2), off = s * CART.axle + ACROSS[j] * wide + ragged[i * 4 + j] * (wide / 0.115);
      const x = at.x - go.z * off, z = at.z + go.x * off;
      return new Vector3(x, ctx.h(x, z) + UP[j], z);
    }, n, 3, (_p, i, j) => out.copy(j === 1 || j === 2 ? deep : edge).lerp(edge, i === 0 || i === n ? 1 : ragged[i * 4 + j] * 6 + 0.16));
    const up = g.getAttribute("normal");
    for (let k = 0; k < up.count; k++) up.setXYZ(k, 0, 1, 0);
    put(ctx, "flat", g, flat, 0, 0, 0, 0, 0, 0, 0xffffff, false);
    from = to + 0.12 + r() * 0.5;
  }
}

/** `f` is the cart's own frame: shafts along +z, tail to -z. */
export function buildTollCart(
  put: typeof Put, ctx: Ctx, f: Frame,
  env: { players: () => PlayerState[]; say: (s: string) => void; audio: { clack(): void } },
  foe: (at: Vector3, r: number) => boolean,
  back: (at: Vector3, r: number) => boolean,
) {
  const face = CART.tail - 0.055, V = (x: number, y: number, z: number) => new Vector3(x, y, z);
  put(ctx, "planksDark", boxUV(1.42, 0.6, 0.05, 1, 1), f, 0, 0.86, CART.tail - 0.02, 0, 0, 0, 0xb08e6c);
  for (const s of [-1, 1]) put(ctx, "metal", new BoxGeometry(0.05, 0.6, 0.065), f, s * 0.64, 0.86, CART.tail - 0.02, 0, 0, 0, 0x4a4540, false);
  // the marks: a ring with a T in it, daubed twice from one stencil, to the left of whoever stands behind the cart
  for (const [x, y, turn] of [[0.46, 0.88, 0.06], [0.07, 0.85, -0.2]]) {
    const daub = (g: BoxGeometry | TorusGeometry) => put(ctx, "flat", g.rotateZ(turn), f, x, y, face + 0.006, 0, 0, 0, 0xd2bd94, false);
    daub(new TorusGeometry(0.155, 0.02, 4, 18).scale(1, 1, 0.5));
    daub(new BoxGeometry(0.17, 0.036, 0.02).translate(0, 0.055, 0));
    daub(new BoxGeometry(0.036, 0.15, 0.02).translate(0, -0.03, 0));
  }

  // the hide over them, and where it lies when it has been pulled off
  const COLS = 7, ROWS = 4, tone = new Color(0x6d4a34), dark = new Color(0x2c1d14), shade = new Color();
  const paint = (_p: Vector3, i: number, j: number, inside: boolean) => shade.copy(tone).lerp(dark, inside ? 0.45 : ((i * 3 + j * 5) % 4) * 0.08);
  const over = sheet((i, j) => {
    const u = i / COLS - 0.5, v = j / ROWS;
    return V(-u * 1.46, 1.2 - v * (0.68 + 0.07 * Math.sin(i * 2.1)), CART.tail - (j ? 0.085 + 0.03 * Math.sin(i * 1.9 + j) + 0.05 * v : -0.05));
  }, COLS, ROWS, paint);
  const down = sheet((i, j) => {
    const u = i / COLS - 0.5, v = j / ROWS;
    return V(-u * 1.15 - 0.3 + 0.08 * Math.sin(j * 2.3), 0.05 + 0.11 * Math.abs(Math.sin(i * 1.7 + j * 1.3)), CART.tail - 0.16 - v * 0.5 - 0.06 * Math.sin(i * 1.4));
  }, COLS, ROWS, paint).applyMatrix4(f.m);
  put(ctx, "flat", over, f, 0, 0, 0, 0, 0, 0, 0xffffff);
  const hide: Piece = { key: "flat", from: floats(over, "position"), to: floats(down, "position"), before: floats(over, "normal"), after: floats(down, "normal") };

  const mid = f.at(0, 0, 0), stand = f.at(-0.85, 0, CART.tail - 0.95);
  let found: Object3D | null = null, ready = false, off = -1; // seconds since the hide was pulled
  const me = () => env.players()[0] as (PlayerState & { regenT?: number }) | undefined;

  const interact: ZoneInteract = {
    x: stand.x, z: stand.z, r: 1.7,
    label() {
      const p = me();
      return !p || p.dead || !ready || off >= 0 || (p.regenT ?? 0) > 0 || foe(mid, CART.safe) ? null : "Pull the hide off the cart";
    },
    act() {
      if (!interact.label()) return;
      off = 0;
      env.audio.clack();
      env.say("Two toll marks, daubed side by side. Find this cart on their tally.");
    },
  };

  return {
    interact,
    /** He has seen the marks. */
    get seen() { return off >= 0; },
    tend(root: Object3D, dt: number) {
      if (found !== root) {
        found = root;
        ready = find(root, [hide]);
        if (off >= 0) off = 0;
      }
      if (off < 0) return;
      const p = me();
      if (p && Math.hypot(p.x - mid.x, p.z - mid.z) > CART.gone && back(mid, CART.safe * 2)) {
        off = -1;
        lay(hide, 0, 0);
      } else if (off < CART.slip) {
        off = Math.min(CART.slip, off + dt);
        const k = off / CART.slip;
        lay(hide, k * k, 0.1);
      }
    },
  };
}
