import { BufferGeometry, Color, Float32BufferAttribute, IcosahedronGeometry, OctahedronGeometry, TorusGeometry, Vector3, type BufferAttribute, type Object3D, type Points } from "three";
import { rng } from "../engine/noise.ts";
import type { PlayerState } from "../play/env.ts";
import { pole, sheet } from "./bandit-tent.ts";
import { find, floats, lay, type Piece } from "./camp-moving.ts";
import type { Ctx, Frame, put as Put } from "./props.ts";
import type { ZoneInteract } from "./zone.ts";

/**
 * The way into the bandits' camp, where the old quarry road runs between the ends of their stakes: a tall pole either
 * side, an iron basket of live coals at its head, and a torn cloth with their mark on it hung facing the road.
 * Everything joins meshes the camp is already drawn with, and the light is the game's own glows.
 *
 * It says from the road who has the camp. While bandits do, the baskets blaze and the colours fly. When the last of
 * them is down the baskets burn low, and the colours can be pulled into the dirt. Let bandits have it again and the
 * baskets are lit, and what was pulled down is knotted back up, askew.
 */
export const GATE = {
  camp: 45, // it is won with no bandit on his feet this near the fire, as at the toll table
  home: 22, // and theirs again with one this near it,
  away: 25, // and you this far from the gate
  low: 5, // seconds the baskets take to burn down, or to catch
  fall: 0.8, // and a cloth to come down
  tell: 42, // how near the gate you see that they are back
  safe: 14, // no pulling at cloths with a bandit this near
};
export const BASKET = 3.15, CLOTH = { wide: 0.95, long: 1.55, top: 2.62 };
const WOOD = 0x6e553c, IRON = 0x3a3634, GLOW = 3.4;

type Hung = Piece & { askew: Float32Array; askewN: Float32Array };

/**
 * One pole. `f` looks into the camp along x, so the cloth hangs on the side travellers come from (-x). `side` is which
 * side of the road it stands on along z (1 or -1): the cloth is hung towards the road, and torn differently on each.
 */
export function banditGatePole(put: typeof Put, ctx: Ctx, f: Frame, side: 1 | -1) {
  const r = rng(side > 0 ? 41 : 67), V = (x: number, y: number, z: number) => new Vector3(x, y, z);
  put(ctx, "bark", pole(V(0, -0.3, side * 0.12), V(0, BASKET, 0), 0.085, 7), f, 0, 0, 0, 0, 0, 0, WOOD);
  for (const x of [-1, 1]) put(ctx, "bark", pole(V(x * 0.55, -0.1, side * 0.35), V(0, 1.05, side * 0.06), 0.055), f, 0, 0, 0, 0, 0, 0, WOOD);
  // the arm the cloth hangs from, a little askew
  const z0 = side * 0.18, z1 = -side * (CLOTH.wide + 0.12);
  put(ctx, "bark", pole(V(-0.12, CLOTH.top + 0.06, z0), V(-0.12, CLOTH.top - 0.02, z1), 0.045), f, 0, 0, 0, 0, 0, 0, WOOD);

  const coals: Piece[] = [], cloths: Hung[] = [];
  // the basket: two hoops and the bars between them, heaped over with coals
  for (const [y, wide] of [[0.02, 0.17], [0.34, 0.29]]) put(ctx, "metal", new TorusGeometry(wide, 0.024, 4, 10).rotateX(Math.PI / 2), f, 0, BASKET + y, 0, 0, 0, 0, IRON, false);
  for (let k = 0; k < 7; k++) {
    const q = (k / 7) * Math.PI * 2, c = Math.cos(q), s = Math.sin(q);
    put(ctx, "metal", pole(V(c * 0.16, BASKET, s * 0.16), V(c * 0.31, BASKET + 0.42, s * 0.31), 0.022, 4), f, 0, 0, 0, 0, 0, 0, IRON, false);
  }
  for (let k = 0; k < 15; k++) {
    const q = k * 2.4, out = 0.23 * Math.sqrt(k / 15), s = 0.085 + r() * 0.05;
    const hot = k % 4 !== 3; // here and there one burnt out
    const x = Math.cos(q) * out, y = BASKET + 0.44 - out * 0.75 + r() * 0.05, z = Math.sin(q) * out, coal = new IcosahedronGeometry(s, 0);
    put(ctx, hot ? "ember" : "bark", coal, f, x, y, z, r() * 3, r() * 3, 0, hot ? 0xffffff : 0x2e2723, false);
    if (!hot || k === 5) continue; // and one never quite goes out
    // the cinder in the heart of it, bare once the glow has gone
    put(ctx, "bark", new OctahedronGeometry(s * 0.8, 0), f, x, y, z, k, k * 2, 0, 0x3a322d, false);
    const from = floats(coal, "position"), normal = floats(coal, "normal"), heart = f.at(x, y, z);
    coals.push({ key: "ember", from, to: from.map((_, i) => (i % 3 === 0 ? heart.x : i % 3 === 1 ? heart.y : heart.z)), before: normal, after: normal });
  }

  // the cloth. u runs out along the arm, v down from it, and it stands `lift` off itself
  type Way = (u: number, v: number, lift: number) => Vector3;
  const tear = Array.from({ length: 9 }, () => r() * 0.32), sway = side * 0.7;
  const flying: Way = (u, v, lift) => {
    const fold = 0.05 * Math.sin(u * 9 + sway) * (0.35 + v), k = Math.min(7, Math.floor(u * 8)), ragged = tear[k] + (tear[k + 1] - tear[k]) * (u * 8 - k);
    return V(-0.17 - fold - 0.1 * v * v - lift, CLOTH.top - v * CLOTH.long + ragged * v ** 6, -side * (0.06 + u * CLOTH.wide * (1 - 0.08 * v)));
  };
  // in the dirt under its arm, rucked up, the foot of it towards the road
  const down: Way = (u, v, lift) => {
    const x = -0.12 - v * 0.95 - 0.07 * Math.sin(u * 7), z = -side * (0.1 + u * 0.88 + 0.08 * Math.sin(v * 8 + side)), g = f.at(x, 0, z);
    return V(x, ctx.h(g.x, g.z) - f.at(0, 0, 0).y + 0.05 + 0.075 * (Math.sin(u * 10 + v * 3) * Math.sin(v * 9 + u * 2) + 1) + lift, z);
  };
  // knotted up again by what was left of it: the outer end hangs slack, and it is shorter for the knot
  const askew: Way = (u, v, lift) => {
    const a = flying(u, v, lift);
    return V(a.x - 0.08 * u, a.y - 0.42 * u * u + 0.2 * v * (1 - u) * CLOTH.long, a.z * (1 - 0.16 * v));
  };
  const ways = [flying, down, askew];
  /** Built each way, put up the first way, and ready to go between them. */
  const hang = (build: (way: Way) => BufferGeometry, color?: number, shadow?: boolean) => {
    const [fly, ...rest] = ways.map(build);
    for (const g of rest) g.applyMatrix4(f.m);
    put(ctx, "flat", fly, f, 0, 0, 0, 0, 0, 0, color, shadow);
    const [a, b, c] = [fly, ...rest].map((g) => ({ at: floats(g, "position"), n: floats(g, "normal") }));
    cloths.push({ key: "flat", from: a.at, to: b.at, before: a.n, after: b.n, askew: c.at, askewN: c.n });
  };
  const red = new Color(0x66302a), lit = new Color(0x84503a), mud = new Color(0x3c2620), back = new Color(0x4a1f15), out = new Color();
  hang((way) => sheet((i, j) => way(side > 0 ? 1 - i / 8 : i / 8, j / 6, 0), 8, 6, (_p, i, j, inside) => {
    if (inside) return out.copy(back);
    out.copy(red).lerp(lit, Math.max(0, 0.7 - j * 0.28)); // the coals above it catch the top
    return out.lerp(mud, Math.max(0, (j - 3) * 0.2)).multiplyScalar(i % 2 ? 0.86 : 1.06);
  }));

  // their mark, daubed on in bone white: two blades crossed, a guard to each
  hang((way) => {
    const pos: number[] = [], col: number[] = [], bone = new Color(0xc4ae86), worn = new Color(0x9a7a58), dab = new Color();
    const daub = (a: [number, number], b: [number, number], wide: number, point = 1) => {
      const n = 4, du = b[0] - a[0], dv = b[1] - a[1], l = Math.hypot(du, dv), pu = (-dv / l) * wide, pv = (du / l) * wide * 0.62;
      const thin = (k: number) => point + (1 - point) * Math.min(1, k / 2); // a blade comes to its point
      const on = (k: number, s: number, w: Way) => w(Math.min(1, Math.max(0, a[0] + (du * k) / n + pu * s * thin(k))), a[1] + (dv * k) / n + pv * s * thin(k), 0.03);
      for (let k = 0; k < n; k++) {
        const quad = (w: Way) => [on(k, -1, w), on(k + 1, -1, w), on(k + 1, 1, w), on(k, 1, w)], h = quad(flying), p = quad(way);
        const face = h[1].sub(h[0]).cross(h[2].sub(h[0])).x < 0; // turned to the road
        for (const q of face ? [0, 1, 2, 0, 2, 3] : [0, 2, 1, 0, 3, 2]) { pos.push(p[q].x, p[q].y, p[q].z); dab.copy(worn).lerp(bone, 0.3 + 0.7 * r()); col.push(dab.r, dab.g, dab.b); }
      }
    };
    daub([0.22, 0.14], [0.78, 0.62], 0.048, 0.15);
    daub([0.78, 0.14], [0.22, 0.62], 0.048, 0.15);
    daub([0.58, 0.57], [0.75, 0.46], 0.03);
    daub([0.42, 0.57], [0.25, 0.46], 0.03);
    const mark = new BufferGeometry();
    mark.setAttribute("position", new Float32BufferAttribute(pos, 3));
    mark.setAttribute("color", new Float32BufferAttribute(col, 3));
    mark.setIndex(Array.from({ length: pos.length / 3 }, (_, i) => i));
    mark.computeVertexNormals();
    return mark;
  }, 0xffffff, false);

  const g = f.at(-0.1, BASKET + 0.45, 0);
  ctx.glows.push({ x: g.x, y: g.y, z: g.z, size: GLOW, color: 0xff8a38 });
  return { coals, cloths, glow: g, foot: f.at(0, 0, 0), stand: f.at(-0.9, 0, -side * 0.6) };
}

/** Who has the camp, told by both poles. `fire` is the camp's middle. */
export function tendGate(
  poles: ReturnType<typeof banditGatePole>[], fire: Vector3,
  env: { players: () => PlayerState[]; say: (s: string) => void; audio: { clack(): void } },
  /** as the camp's fire knows them: whether a bandit is, or may be, and whether one we have seen is, on his feet near a place */
  foe: (at: Vector3, r: number) => boolean,
  seen: (at: Vector3, r: number) => boolean,
) {
  const mid = poles.reduce((s, p) => s.add(p.foot), new Vector3()).divideScalar(poles.length), coals = poles.flatMap((p) => p.coals), pieces = [...coals, ...poles.flatMap((p) => p.cloths)];
  // of each pole's cloth: whether it is down, how far on its way there, and whether it has been put back up since
  const state = poles.map(() => ({ down: false, k: 0, askew: false }));
  let found: Object3D | null = null, ready = false, won = false, low = 0, news = false;
  let halo: { size: BufferAttribute; at: number[] } | null = null;
  const me = () => env.players()[0] as (PlayerState & { regenT?: number }) | undefined;

  const drape = (i: number) => {
    const { k, askew } = state[i];
    for (const c of poles[i].cloths) lay(askew ? { ...c, from: c.askew, before: c.askewN } : c, k * k, 0);
  };
  const burn = () => {
    const k = low * low * (3 - 2 * low);
    for (const c of coals) lay(c, k, 0);
    if (!halo) return;
    for (const i of halo.at) halo.size.setX(i, GLOW * (1 - 0.72 * k));
    halo.size.needsUpdate = true;
  };
  /** The game draws all of a zone's glows as one: which of them are ours. */
  const glows = (root: Object3D) => {
    for (const o of root.children as Points[]) {
      const size = o.geometry?.getAttribute("gsize") as BufferAttribute | undefined, pos = o.geometry?.getAttribute("position");
      if (!size) continue;
      const at = poles.map(({ glow: g }) => { for (let i = 0; i < pos.count; i++) if (Math.hypot(pos.getX(i) - g.x, pos.getY(i) - g.y, pos.getZ(i) - g.z) < 0.01) return i; return -1; });
      if (at.every((i) => i >= 0)) return { size, at };
    }
    return null;
  };

  const interacts: ZoneInteract[] = poles.map(({ stand }, i) => ({
    x: stand.x, z: stand.z, r: 1.9,
    label() {
      const p = me();
      return !p || p.dead || !ready || !won || state[i].down || (p.regenT ?? 0) > 0 || foe(stand, GATE.safe) ? null : "Pull down their colours";
    },
    act() {
      if (!interacts[i].label()) return;
      state[i].down = true;
      env.audio.clack();
      env.say(state.every((s) => s.down) ? "Both down. Nobody's colours fly over this road now." : "Into the dirt with it. The other still flies.");
    },
  }));

  return {
    interacts,
    get won() { return won; },
    tend(root: Object3D, dt: number) {
      if (found !== root) {
        found = root;
        halo = null;
        ready = find(root, pieces);
        burn();
        poles.forEach((_, i) => drape(i));
      }
      if (!halo && (halo = glows(root))) burn(); // they are lit a little after the camp is built
      const p = me(), far = p ? Math.hypot(p.x - mid.x, p.z - mid.z) : Infinity;
      if (!won) won = !foe(fire, GATE.camp);
      else if (far > GATE.away && seen(fire, GATE.home)) {
        won = false;
        news = true;
        state.forEach((s, i) => {
          if (!s.down) return;
          Object.assign(s, { down: false, k: 0, askew: true });
          drape(i);
        });
      }
      if (won) news = false;
      if (news && p && !p.dead && far < GATE.tell) {
        news = false;
        env.say(state.some((s) => s.askew) ? "Their colours are knotted up again. The bandits are back." : "The gate fires are lit again. The bandits are back.");
      }
      const to = Math.min(1, Math.max(0, low + (won ? dt : -dt) / GATE.low));
      if (to !== low) {
        low = to;
        burn();
      }
      state.forEach((s, i) => {
        if (!s.down || s.k === 1) return;
        s.k = Math.min(1, s.k + dt / GATE.fall);
        drape(i);
      });
    },
  };
}
