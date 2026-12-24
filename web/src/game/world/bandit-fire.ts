import { Color, CylinderGeometry, IcosahedronGeometry, LatheGeometry, Vector2, Vector3, type Object3D, type PointLight } from "three";
import { rockGeo, tint } from "../engine/kit.ts";
import { rng } from "../engine/noise.ts";
import { FireWarmth, type Place, type Seat } from "./fire-warmth.ts";
import type { Ctx, Frame, put as Put } from "./props.ts";

/**
 * The bandits' fire on the old quarry road: a sooted ring, charred logs over a bed of coals, a full flame, a wisp of
 * smoke and a pool of warm light that reaches the men around it.
 *
 * The game picks a flame by the height of its anchor above the sea, not above the ground, so this camp on its rise was
 * given a brazier's: half the size, under half the light, hung a hand above the logs. `tend` puts that right on the
 * fire the game already draws.
 *
 * Draws: none of its own. The pit joins the camp's merged stone, bark and ember meshes; the flame, its lights and the
 * smoke are ones the game had already.
 */
const FLAME = { size: 1.05, foot: 0.06, light: 2.3, reach: 17, fade: 1.15, warm: 0xff8440, smoke: 0.4, embers: 1.5, wind: 0.1 };

/** The parts of the vendored Fire used here. */
type Flame = Object3D & {
  setType(name: string, size?: number): void;
  smoke: number;
  embers: number;
  wind: number;
  lightStrength: number;
  intensity: number;
  light: PointLight | null;
  fill: PointLight | null;
};
const isFlame = (o: Object3D): o is Flame => typeof (o as Partial<Flame>).setType === "function";

/** A sack of somebody's grain: flat-footed, slumped at the belly, gathered and tied at the neck. Drawn with the tents. Returns the sack and its cord. */
export function banditSack(put: typeof Put, ctx: Ctx, f: Frame, lean: number) {
  const g = new LatheGeometry([[0, 0], [0.23, 0], [0.29, 0.13], [0.27, 0.29], [0.17, 0.43], [0.06, 0.5], [0.12, 0.6]].map(([r, y]) => new Vector2(r, y)), 12);
  const p = g.getAttribute("position");
  for (let i = 0; i < p.count; i++) {
    const x = p.getX(i), y = p.getY(i), z = p.getZ(i), a = Math.atan2(z, x);
    const fold = 1 + Math.cos(a * 6) * (y > 0.35 ? 0.16 : 0.03); // the cloth creases towards the cord
    p.setXYZ(i, x * fold + lean * y * y, y, z * fold * 0.88);
  }
  g.computeVertexNormals();
  // the lathe's first and last columns are the same cloth: one normal between them, or the join shows as a crease
  const n = g.getAttribute("normal"), last = p.count - 7, a = new Vector3(), b = new Vector3();
  for (let i = 0; i < 7; i++) {
    a.fromBufferAttribute(n, i).add(b.fromBufferAttribute(n, last + i)).normalize();
    n.setXYZ(i, a.x, a.y, a.z);
    n.setXYZ(last + i, a.x, a.y, a.z);
  }
  const cloth = new Color(0x8c7450), dirt = new Color(0x4e3f2c), out = new Color();
  tint(g, (x, y, z) => out.copy(dirt).lerp(cloth, Math.min(1, 0.25 + y * 3.2) * (y > 0.35 ? 0.8 + 0.2 * Math.cos(Math.atan2(z, x) * 6) : 1)));
  put(ctx, "flat", g, f, 0, 0, 0);
  const cord = new CylinderGeometry(0.075, 0.075, 0.03, 8);
  put(ctx, "flat", cord, f, lean * 0.25, 0.5, 0, 0, 0, 0, 0x2e241a, false);
  return [g, cord];
}

/**
 * How the fire burns from moment to moment, as shares of its usual self. `burn` is the flame: it breathes over some
 * seconds and now and then a log settles and it leaps. `glow` is the light on the tents: that, with a quick shiver.
 */
export function fireMood(t: number) {
  const breath = 0.09 * Math.sin(t * 0.83) + 0.07 * Math.sin(t * 1.91 + 1.3);
  const since = (t + 2 * Math.sin(t * 0.11)) % 7.3, leap = since < 2.4 ? 0.42 * Math.min(1, since * 5) * Math.exp(-since * 1.7) : 0;
  const shiver = 0.1 * Math.sin(t * 9.7 + 2 * Math.sin(t * 2.3)) + 0.07 * Math.sin(t * 15.1 + 1.7) + 0.05 * Math.sin(t * 23.3 + Math.sin(t * 5.1));
  return { burn: 1 + breath + leap, glow: 1 + breath * 0.6 + shiver };
}

/** What an armful of wood does to it, `t` seconds after the bell: up as somebody gets to it, and slowly down again. */
export function fireFed(t: number) {
  const s = (a: number, b: number) => { const k = Math.min(1, Math.max(0, (t - a) / (b - a))); return k * k * (3 - 2 * k); };
  return s(0.7, 1.5) * (1 - s(4.5, 9));
}

/**
 * What tells you of the camp from the west road, 60 m off, before you can make out a man in it. The game's smoke thins
 * out at the treetops, so it is taken up twice more, leaning with the breeze as it goes, and stands over the wood.
 */
const plume = (a: Vector3) => [new Vector3(a.x + 1.3, a.y + 6, a.z + 0.6), new Vector3(a.x + 2.8, a.y + 10.5, a.z + 1.3)];
/**
 * Firelight caught in that smoke, fainter as it climbs; and, first, low and beyond the fire as you come by the road, a
 * haze that the men at the fire stand dark against. All of it follows the dark, as the game's other glows do.
 */
const BEACON = [
  { x: 4, y: 1.6, z: 0.4, size: 17, color: 0xc65e24 },
  { x: 0.7, y: 4.2, z: 0.3, size: 12, color: 0xc05a20 },
  { x: 1.8, y: 8, z: 0.8, size: 15, color: 0x9c4418 },
];

export function buildBanditFire(put: typeof Put, ctx: Ctx, f: Frame, seat: Seat | null = null, places: Place[] = [], camp = 0) {
  const r = rng(916);
  for (let k = 0; k < 11; k++) {
    const q = ((k + (r() - 0.5) * 0.5) / 11) * Math.PI * 2, s = 0.17 + r() * 0.1, out = 0.74 + r() * 0.1;
    put(ctx, "stone", rockGeo(90 + k, false, k % 3 ? 0x5c554d : 0x3d3833, 1).scale(s * 1.15, s, s), f, Math.cos(q) * out, 0.04, Math.sin(q) * out, 0, q, 0);
  }
  // the ash bed, then logs leaning in on each other, burnt black where they meet
  put(ctx, "bark", new CylinderGeometry(0.5, 0.66, 0.07, 11), f, 0, 0.03, 0, 0, 0, 0, 0x4a4541, false);
  for (let k = 0; k < 6; k++) {
    const len = 0.8 + r() * 0.3;
    // turned about its own foot, so that the thick end stays in the ash
    const log = new CylinderGeometry(0.04, 0.075, len, 6).rotateX(-0.95 - r() * 0.25).translate(0, 0.2, 0.2);
    put(ctx, "bark", log, f, 0, 0, 0, 0, ((k + r() * 0.4) / 6) * Math.PI * 2, 0, k % 2 ? 0x2e2723 : 0x5a4a3e);
  }
  for (let k = 0; k < 16; k++) {
    const q = r() * Math.PI * 2, out = Math.sqrt(r()) * 0.46, s = 0.035 + r() * 0.045;
    put(ctx, "ember", new IcosahedronGeometry(s, 0).scale(1.3, 0.7, 1), f, Math.cos(q) * out, 0.08, Math.sin(q) * out, 0, q, 0, 0xffffff, false);
  }
  const anchor = f.at(0, 0.45, 0), smoke = f.at(0, 2.1, 0);
  ctx.fires.push(anchor);
  ctx.smoke.push(smoke);
  ctx.glows.push({ x: anchor.x, y: anchor.y + 0.25, z: anchor.z, size: 5.5, color: 0xff8a38 });
  const column = [smoke, ...plume(anchor)];
  ctx.smoke.push(...column.slice(1));
  for (const g of BEACON) ctx.glows.push({ x: anchor.x + g.x, y: anchor.y + g.y, z: anchor.z + g.z, size: g.size, color: g.color });

  let tended: Flame | null = null, warmth: FireWarmth | null = null, rung = Infinity;
  return {
    smoke: column,
    /** Whether a bandit is, or for all we know may be, on his feet within `r` of a place: all `camp` of them must be known first. */
    foe: (at: Vector3, r: number) => !warmth || warmth.known < camp || warmth.foe(at, r),
    /** Whether one we have seen is. */
    seen: (at: Vector3, r: number) => !!warmth && warmth.foe(at, r),
    /** The toll bell has gone at `at`. With a bandit about, the camp stands to and the fire is fed. */
    ring(at: Vector3) {
      if (!warmth?.foe(anchor, 22)) return !warmth || warmth.known < camp ? "unsure" as const : "nobody" as const;
      warmth.hear(at, 7);
      rung = 0;
      return "camp" as const;
    },
    /** He who rang comes on: they look to him now, at `at`. */
    face: (at: Vector3) => warmth?.hear(at, 5),
    /** He has turned back: they go about their business, and the fire burns down. */
    settle() {
      warmth?.hush();
      if (rung > 1.5) rung = Math.max(rung, 4.5);
    },
    /** Finds the flame the game lit here and makes a campfire of it. Cheap to call every frame. */
    tend(root: Object3D, dt = 0, t = 0) {
      if (warmth?.parent !== root) root.add(warmth = new FireWarmth(anchor, seat, places));
      warmth.tend(root, dt, t);
      if (tended?.parent === root) {
        const { burn, glow } = fireMood(t), fed = fireFed(rung += dt);
        tended.intensity = burn * (1 + 1.5 * fed);
        tended.lightStrength = FLAME.light * glow * (1 + 0.9 * fed);
        tended.embers = FLAME.embers * (1 + 2 * fed);
        return;
      }
      const flame = root.children.find((o): o is Flame => isFlame(o) && Math.hypot(o.position.x - anchor.x, o.position.z - anchor.z) < 0.5);
      if (!flame) return;
      tended = flame;
      flame.setType("campfire", FLAME.size);
      flame.position.copy(new Vector3(anchor.x, anchor.y - 0.45 + FLAME.foot, anchor.z));
      flame.updateMatrix();
      flame.smoke = FLAME.smoke;
      flame.embers = FLAME.embers;
      flame.wind = FLAME.wind;
      flame.lightStrength = FLAME.light;
      for (const l of [flame.light, flame.fill]) if (l) {
        l.color.set(FLAME.warm);
        l.decay = FLAME.fade; // gentler than nature's, so the men at 5 to 8 m are lit without the ash burning white
        l.distance = FLAME.reach;
      }
    },
  };
}
