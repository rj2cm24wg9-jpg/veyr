import { BoxGeometry, Color, CylinderGeometry, IcosahedronGeometry, LatheGeometry, TorusGeometry, Vector2, Vector3, type BufferGeometry, type Object3D } from "three";
import { boxUV } from "../engine/kit.ts";
import { rng } from "../engine/noise.ts";
import type { PlayerState } from "../play/env.ts";
import { pole, sheet } from "./bandit-tent.ts";
import { find, floats, sent, type Part } from "./camp-moving.ts";
import type { Ctx, Frame, put as Put } from "./props.ts";
import type { ZoneInteract } from "./zone.ts";

/**
 * Where the old quarry road becomes the bandits' road: a bell in a frame on the verge with TOLL daubed under it, and a
 * line of rags strung high across to a post on the other side. Nothing bars the way.
 *
 * Ring it and the bell swings, the line jumps, and the camp answers (bandit-fire.ts, fire-warmth.ts). Nothing is sent or
 * saved, and no bandit is any more or less after you for it: it is how they stand and how their fire burns, as you see it.
 *
 * Draws: none of its own. It all joins meshes the camp has already.
 */
export const BELL = {
  wide: 1.5, // between the frame's posts
  line: 3.4, // the rag line's ends above the ground; it hangs SAG lower half way
  sag: 0.4,
  rings: 2.5, // seconds before it can be rung again
  still: 6, // and until everything hangs quiet
};
const WOOD = 0x6e553c, IRON = 0x3a3634, BRONZE = 0xb08040, BONE = 0xd2bd94, HANG = 2.66;

export type Heard = "camp" | "nobody" | "unsure";

type Moves = Part & { how: "bell" | "clapper" | "pull" | "line"; /** along the line, 0 to 1, and how far below it, for each corner */ u?: Float32Array; low?: Float32Array };

/** `f` stands at the frame's road-side post and looks into the camp along x, the road on its -z side: to the right of whoever comes, where no screen has anything in the way; `over` at the post across. */
export function buildTollBell(
  put: typeof Put, ctx: Ctx, f: Frame, over: Frame,
  env: { players: () => PlayerState[]; say: (s: string) => void; audio: { bell(vol?: number, base?: number): void } },
  answer: (at: Vector3) => Heard,
) {
  const r = rng(311), V = (x: number, y: number, z: number) => new Vector3(x, y, z), W = BELL.wide, moving: Moves[] = [];
  const wood = (a: Vector3, b: Vector3, thick: number, sides = 6, tone = WOOD) => put(ctx, "bark", pole(a, b, thick, sides), f, 0, 0, 0, 0, 0, 0, tone);
  const mover = (how: Moves["how"], key: "metal" | "flat", g: BufferGeometry, x: number, y: number, z: number, color: number) => {
    put(ctx, key, g, f, x, y, z, 0, 0, 0, color, false);
    const m: Moves = { how, key, from: floats(g, "position") };
    moving.push(m);
    return m;
  };

  // the frame: the road-side post goes on up to carry the line
  wood(V(0.03, -0.3, 0), V(0, BELL.line + 0.12, 0), 0.085, 7);
  wood(V(-0.02, -0.3, W), V(0, 2.95, W), 0.08, 7);
  wood(V(0, 2.78, -0.22), V(0, 2.8, W + 0.24), 0.065);
  for (const [z, s] of [[0, 1], [W, -1]] as const) wood(V(0, 2.3, z), V(0, 2.76, z + s * 0.36), 0.035, 5);
  for (const z of [0, W]) wood(V(0.7, -0.1, z), V(0.02, 1.35, z), 0.05, 5);

  // the bell, hung from the middle of the beam by an iron strap
  const mid = W / 2;
  put(ctx, "metal", new TorusGeometry(0.085, 0.02, 4, 10), f, 0, 2.78, mid, 0, 0, 0, IRON, false);
  mover("bell", "metal", new LatheGeometry([[0, 0], [0.09, -0.02], [0.14, -0.09], [0.16, -0.26], [0.21, -0.4], [0.255, -0.46], [0.235, -0.475], [0.18, -0.4], [0, -0.3]].reverse().map(([x, y]) => new Vector2(x, y)), 14), 0, HANG, mid, BRONZE);
  mover("bell", "metal", new TorusGeometry(0.168, 0.012, 4, 14).rotateX(Math.PI / 2), 0, HANG - 0.27, mid, 0x7a5a30);
  mover("clapper", "metal", new IcosahedronGeometry(0.055, 1).scale(1, 1.3, 1), 0, HANG - 0.5, mid, IRON);
  // the rope to ring it by, knotted at the end where a hand has blackened it
  mover("pull", "flat", pole(V(-0.1, 1.12, 0.32), V(-0.03, 2.72, 0.3), 0.017, 5), 0, 0, 0, 0xa08a62);
  mover("pull", "flat", new IcosahedronGeometry(0.048, 0).scale(1, 1.5, 1), -0.1, 1.1, 0.32, 0x5e4c36);

  // the board, its word daubed in bone white, and under it the price: three coins
  put(ctx, "planksDark", boxUV(0.05, 0.36, W + 0.16, 1, 1), f, -0.11, 1.72, mid, 0.02, 0, 0.03, 0x6a584a);
  put(ctx, "planksDark", boxUV(0.05, 0.27, W + 0.04, 1, 1), f, -0.11, 1.39, mid, -0.03, 0, 0.03, 0x5a4a3e);
  const daub = (z: number, y: number, long: number, turn: number, thick = 0.052) => put(ctx, "flat", new BoxGeometry(0.012, long, thick), f, -0.146, y, mid + z, turn + (r() - 0.5) * 0.07, 0, 0, BONE, false);
  const HI = 1.72, TALL = 0.25, ACROSS = Math.PI / 2;
  daub(-0.5, HI + 0.11, 0.25, ACROSS); daub(-0.5, HI - 0.01, TALL, 0);
  for (const s of [-1, 1]) { daub(-0.17 + s * 0.085, HI, TALL - 0.03, 0); daub(-0.17, HI + s * 0.11, 0.17, ACROSS); }
  for (const z of [0.12, 0.42]) { daub(z, HI, TALL, 0); daub(z + 0.09, HI - 0.105, 0.19, ACROSS); }
  for (const z of [-0.3, 0, 0.3]) {
    put(ctx, "metal", new CylinderGeometry(0.075, 0.075, 0.022, 12).rotateZ(ACROSS), f, -0.148, 1.39 + (r() - 0.5) * 0.03, mid + z, 0, 0, 0, 0xd8a840, false);
    put(ctx, "metal", new IcosahedronGeometry(0.014, 0), f, -0.164, 1.4, mid + z, 0, 0, 0, IRON, false); // nailed there
  }

  // a lamp on the post, so that it can be read at night
  put(ctx, "metal", pole(V(-0.02, 2.16, 0), V(-0.34, 2.24, -0.1), 0.018, 4), f, 0, 0, 0, 0, 0, 0, IRON, false);
  for (const [y, wide] of [[1.86, 0.075], [2.09, 0.08]]) put(ctx, "metal", new CylinderGeometry(wide * (y > 2 ? 0.35 : 1), wide, 0.03, 6), f, -0.34, y, -0.1, 0, 0, 0, IRON, false);
  for (let k = 0; k < 4; k++) put(ctx, "metal", new BoxGeometry(0.012, 0.22, 0.012), f, -0.34 + Math.cos(k * ACROSS) * 0.06, 1.97, -0.1 + Math.sin(k * ACROSS) * 0.06, 0, 0, 0, IRON, false);
  put(ctx, "ember", new IcosahedronGeometry(0.036, 0).scale(1, 1.7, 1), f, -0.34, 1.95, -0.1, 0, 0, 0, 0xffffff, false);
  const lamp = f.at(-0.36, 1.97, -0.1);
  ctx.glows.push({ x: lamp.x, y: lamp.y, z: lamp.z, size: 2.8, color: 0xffa040 });

  // the post across the road, and the line between
  put(ctx, "bark", pole(V(0.05, -0.3, -0.1), V(0, BELL.line + 0.12, 0), 0.085, 7), over, 0, 0, 0, 0, 0, 0, WOOD);
  put(ctx, "bark", pole(V(0.1, -0.1, -0.75), V(0, 1.5, -0.05), 0.05, 5), over, 0, 0, 0, 0, 0, 0, WOOD);
  const foot = f.at(0, 0, 0), far = over.at(0, BELL.line, 0).sub(foot), near = V(0, BELL.line, 0);
  const along = (u: number) => near.clone().lerp(far, u).add(V(0, -4 * BELL.sag * u * (1 - u), 0));
  const hung = (m: Moves) => {
    const n = m.from.length / 3;
    m.u = new Float32Array(n);
    m.low = new Float32Array(n);
    for (let i = 0; i < n; i++) {
      const u = m.u[i] = Math.min(1, Math.max(0, (m.from[i * 3 + 2] - foot.z) / far.z));
      m.low[i] = Math.max(0, along(u).y + foot.y - m.from[i * 3 + 1] - 0.03);
    }
  };
  const N = 10;
  for (let k = 0; k < N; k++) hung(mover("line", "flat", pole(along(k / N), along((k + 1) / N), 0.02, 4), 0, 0, 0, 0x8a7650));
  const cloths = [0x7a352c, 0xa08a66, 0x5a4636, 0x84503a, 0xb09a74, 0x6a2e28], shade = new Color(), dark = new Color(0x2e2018);
  for (let k = 0; k < 9; k++) {
    const u = (k + 0.7 + r() * 0.5) / 9.8, top = along(u), wide = 0.13 + r() * 0.08, long = 0.34 + r() * 0.16, tear = (r() - 0.5) * 0.12, tone = new Color(cloths[k % cloths.length]);
    hung(mover("line", "flat", sheet((i, j) => V(0.03 * Math.sin(i * 2 + j + k), top.y - (j / 2) * (long + (i - 0.5) * tear), top.z + (i - 0.5) * wide * (1 - j * 0.14)), 1, 2,
      (_p, _i, j, inside) => shade.copy(tone).lerp(dark, inside ? 0.35 : j * 0.1)), 0, 0, 0, 0xffffff));
  }

  const hangs = f.at(0, HANG + 0.1, mid), stand = f.at(-1, 0, -0.1);
  let found: Object3D | null = null, ready = false, since = Infinity, tolls = 0;
  const me = () => env.players()[0];

  const interact: ZoneInteract = {
    x: stand.x, z: stand.z, r: 2.3,
    label() {
      const p = me();
      return !p || p.dead || !ready || since < BELL.rings ? null : "Ring the toll bell";
    },
    act() {
      if (!interact.label()) return;
      since = 0;
      tolls = 0;
      const heard = answer(hangs);
      env.say(heard === "camp" ? "They have heard. Wood goes on the fire, and blades come up." : heard === "nobody" ? "The bell carries over an empty camp. Nobody comes to be paid." : "The bell carries up the road.");
    },
  };

  /** Everything as it hangs `t` seconds after a pull; at `still` and after, exactly as it was put. */
  const swing = (t: number) => {
    const fade = Math.max(0, 1 - t / BELL.still), calm = Math.exp(-t * 0.6) * fade;
    const a = 0.8 * calm * Math.sin(t * 6.2), b = 1.05 * calm * Math.sin(t * 6.2 - 0.55), tug = -0.16 * Math.max(0, Math.sin(Math.min(1, t / 0.45) * Math.PI));
    for (const m of moving) {
      if (!m.at) continue;
      const p = m.at.pos.array, s = m.at.start, q = m.from;
      for (let i = 0; i < q.length; i += 3) {
        let dx = 0, dy = 0;
        if (m.how === "line") {
          const u = m.u![i / 3], low = m.low![i / 3], free = Math.sin(u * Math.PI);
          dy = 0.17 * calm * free * Math.sin(t * 11 - u * 9);
          dx = low * 1.1 * calm * Math.sin(t * 7.5 - u * 6);
          dy += low * 0.45 * calm * (1 - Math.cos(t * 7.5 - u * 6));
        } else if (m.how === "pull") dy = tug;
        else {
          const x = q[i] - hangs.x, y = q[i + 1] - hangs.y, turn = m.how === "bell" ? a : b, c = Math.cos(turn), n = Math.sin(turn);
          dx = x * c - y * n - x;
          dy = x * n + y * c - y;
        }
        p[s + i] = fade ? q[i] + dx : q[i];
        p[s + i + 1] = fade ? q[i + 1] + dy : q[i + 1];
      }
      sent(m);
    }
  };

  return {
    interact, swing,
    tend(root: Object3D, dt: number) {
      if (found !== root) {
        found = root;
        ready = find(root, moving);
      }
      if (since >= BELL.still) return;
      since = Math.min(BELL.still, since + dt);
      // the clapper falls as the bell comes to the end of each swing, fainter every time
      if (tolls < 4 && since >= 0.2 + tolls * 0.507) env.audio.bell(0.2 * 0.62 ** tolls++, 330);
      swing(since);
    },
  };
}
