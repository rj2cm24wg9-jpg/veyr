import { BoxGeometry, BufferGeometry, Color, ConeGeometry, Euler, Matrix4, PlaneGeometry, RingGeometry, Vector3, type Object3D } from "three";
import { boxUV } from "../engine/kit.ts";
import type { PlayerState } from "../play/env.ts";
import { sheet } from "./bandit-tent.ts";
import { find, floats, lay, type Piece } from "./camp-moving.ts";
import type { Ctx, Frame, put as Put } from "./props.ts";
import type { ZoneInteract } from "./zone.ts";

/**
 * What the bandits hid from each other. With the camp won, its two beds, a sack and a crate can be turned over. Two of
 * the four have a toll receipt in them, and both receipts bear the one mark that is on the cart they kept
 * (bandit-cart.ts); nailed up over their tally they stand beside its single stroke. When bandits have the camp again and
 * you are well away, everything is put back, and the receipts are somewhere else.
 *
 * Draws: none of its own. Nothing is given, sent or saved: each player searches for himself.
 */
export const SEARCH = {
  camp: 22, // no searching with a bandit on his feet this near the fire
  gone: 30, // and with you this far from it do bandits who are back put things in order
  turn: 0.7, // seconds to turn a place over
  slip: 3.4, // and until what was in it has been held up, looked at and pocketed
  nail: 0.35,
  hides: [[0, 3], [2, 1], [3, 2], [1, 0]], // which two, each time they have the camp
};

/** What is moved when a place is searched, as it was built: `f` is the frame it was built in. */
export type Hiding = { f: Frame; parts: BufferGeometry[] };

const IDLE = { bed: "Straw and fleas. Nothing hidden here.", sack: "Barley, down to the seams. Nothing hidden here.", crate: "Quarry iron. Nothing hidden here." };

/** `board` is the frame of the toll table, and `at` where on it the tally's middle stands. */
export function buildCampSearch(
  put: typeof Put, ctx: Ctx, fire: Vector3, places: { beds: Hiding[]; sack: Hiding; crate: Hiding }, board: Frame, at: { x: number; z: number },
  env: { players: () => PlayerState[]; say: (s: string) => void; audio: { clack(): void; pickup(): void; step(surface: "grass" | "wood"): void } },
  foe: (at: Vector3, r: number) => boolean,
  back: (at: Vector3, r: number) => boolean,
) {
  const V = (x: number, y: number, z: number) => new Vector3(x, y, z);
  /** A part already in the world, and where `how` takes each of its corners in its frame. */
  const bend = (f: Frame, g: BufferGeometry, how: (p: Vector3) => Vector3): Piece => {
    const end = g.clone().applyMatrix4(f.m.clone().invert()), p = end.getAttribute("position"), v = new Vector3();
    for (let i = 0; i < p.count; i++) how(v.fromBufferAttribute(p, i)).toArray(p.array, i * 3);
    end.applyMatrix4(f.m).computeVertexNormals();
    return { key: g.userData.key ?? "flat", from: floats(g, "position"), to: floats(end, "position"), before: floats(g, "normal"), after: floats(end, "normal") };
  };
  /** Something not there yet: until then all of it is the one point `from`. */
  const grow = (f: Frame, g: BufferGeometry, from: Vector3, color = 0xffffff): Piece => {
    const end = g.clone().applyMatrix4(f.m), p = g.getAttribute("position");
    for (let i = 0; i < p.count; i++) p.setXYZ(i, from.x, from.y, from.z);
    put(ctx, "flat", g, f, 0, 0, 0, 0, 0, 0, color, false);
    const n = floats(end, "normal");
    return { key: "flat", from: floats(g, "position"), to: floats(end, "position"), before: n, after: n };
  };
  /** A receipt, creased in four and curling, with the road's mark on it, facing +z: its parts and their colours. */
  const paper = () => {
    const page = new Color(0xd9c79c), crease = new Color(0xa8946a), out = new Color();
    const parts: [BufferGeometry, number][] = [
      [sheet((i, j) => V((i / 4 - 0.5) * 0.22, (0.5 - j / 4) * 0.29, i === 2 ? -0.008 : i % 4 ? 0 : 0.012), 4, 4, (_p, i, j) => out.copy(i === 2 || j === 2 ? crease : page)), 0xffffff],
      [new RingGeometry(0.056, 0.073, 14).translate(0, 0.02, 0.014), 0x4a2416],
      [new PlaneGeometry(0.066, 0.017).translate(0, 0.043, 0.014), 0x4a2416],
      [new PlaneGeometry(0.017, 0.058).translate(0, 0.012, 0.014), 0x4a2416],
    ];
    return parts;
  };
  const receipt = (f: Frame, pose: Matrix4, from: Vector3): Piece[] => paper().map(([g, color], i) => grow(f, g.applyMatrix4(pose), from.clone().add(V(i * 0.004, 0, 0)), color));
  const still = new Matrix4(), sheets = paper().map(([g]) => g);
  /** Up out of its hiding place and into his left hand, the mark towards whoever looks over his shoulder. */
  const hold = (slip: Piece[], p: PlayerState) => {
    const s = Math.sin(p.yaw), c = Math.cos(p.yaw);
    const pose = new Matrix4().makeRotationFromEuler(new Euler(-0.12, p.yaw + Math.PI, 0.06, "YXZ")).scale(V(1.35, 1.35, 1.35)).setPosition(p.x + c * 0.62 + s * 0.15, p.y + 1.32, p.z - s * 0.62 + c * 0.15);
    slip.forEach((piece, i) => {
      const g = sheets[i].clone().applyMatrix4(pose);
      piece.to = floats(g, "position");
      piece.before = piece.after = floats(g, "normal");
    });
  };

  type Spot = { kind: keyof typeof IDLE; f: Frame; mid: Vector3; move: Piece[]; slip: Piece[] };
  const spots: Spot[] = [], built = new Map<Piece, Float32Array>(); // and how a slip's normals were built
  for (const { f, parts: [blanket, roll] } of places.beds) {
    // the straw under the blanket, which is thrown back over itself, and the rolled cloak off to one side
    put(ctx, "flat", new BoxGeometry(0.68, 0.05, 1.64), f, 0, 0.03, 0, 0, 0, 0, 0x9c8248, false);
    const off = new Matrix4().makeTranslation(0.62, -0.03, -0.42).multiply(new Matrix4().makeRotationY(0.9)).multiply(new Matrix4().makeTranslation(0, 0, 0.74));
    spots.push({
      kind: "bed", f, mid: f.at(0, 0, 0),
      move: [
        bend(f, blanket, (p) => p.z > 0.01 ? p.set(p.x * 1.04, 0.28 - p.y, -p.z * 0.9) : p.z > -0.01 && p.y < 0.03 ? p.set(p.x, 0.2, 0.09) : p),
        bend(f, roll, (p) => p.applyMatrix4(off)),
      ],
      slip: receipt(f, still, V(0.04, 0.02, 0.4)),
    });
  }
  {
    // the sack is tipped over by the neck, and what was in it runs out
    const { f, parts } = places.sack, foot = 0.27;
    const over = new Matrix4().makeTranslation(foot, 0.02, 0).multiply(new Matrix4().makeRotationZ(-1.5)).multiply(new Matrix4().makeTranslation(-foot, 0, 0));
    const heap = new ConeGeometry(0.36, 0.15, 11, 2), p = heap.getAttribute("position");
    for (let i = 0; i < p.count; i++) p.setXYZ(i, p.getX(i) * (1.15 + 0.18 * Math.sin(i * 2.7)), p.getY(i) + 0.075, p.getZ(i) * (1 + 0.16 * Math.cos(i * 3.9)));
    heap.computeVertexNormals();
    spots.push({
      kind: "sack", f, mid: f.at(0, 0, 0),
      move: [...parts.map((g) => bend(f, g, (q) => q.applyMatrix4(over))), grow(f, heap.translate(1.02, -0.01, 0), V(0.05, 0.12, 0), 0xb0924e)],
      slip: receipt(f, still, V(0.02, 0.14, 0.03)),
    });
  }
  {
    // the crate's lid goes over the side, to lean where it falls
    const { f, parts } = places.crate, pose = (x: number, y: number, z: number, rx: number, ry: number) => new Matrix4().makeRotationFromEuler(new Euler(rx, ry, 0)).setPosition(x, y, z);
    const off = pose(0.04, 0.33, 0.54, Math.PI / 2 - 0.36, 0.06).multiply(pose(0.2, 0.665, 0.06, 0, 0.3).invert());
    spots.push({
      kind: "crate", f, mid: f.at(0, 0, 0),
      move: parts.map((g) => bend(f, g, (q) => q.applyMatrix4(off))),
      slip: receipt(f, still, V(0.1, 0.3, 0)),
    });
  }

  // a second, smaller board over the tally's, with nothing on it: room for two receipts
  put(ctx, "planksDark", boxUV(0.7, 0.36, 0.03, 1, 1), board, at.x, 1.55, at.z - 0.06, -0.1, 0, -0.03, 0x6e5c4c);
  const nailed = [-1, 1].flatMap((s) => receipt(board, new Matrix4().makeRotationFromEuler(new Euler(-0.1, 0, s * 0.07)).setPosition(at.x + s * 0.16, 1.55, at.z - 0.035), V(at.x + s * 0.16, 1.55, at.z - 0.06)));

  const stand = board.at(0, 0, 0.9), tally = board.at(at.x, 0, at.z), all = [...spots.flatMap((s) => [...s.move, ...s.slip]), ...nailed];
  const since = spots.map(() => -1); // seconds since each was searched
  let found: Object3D | null = null, ready = false, round = 0, up = -1; // and since the receipts were nailed up
  const me = () => env.players()[0] as (PlayerState & { regenT?: number }) | undefined;
  const may = () => { const p = me(); return !!p && !p.dead && ready && !((p.regenT ?? 0) > 0) && !foe(fire, SEARCH.camp); };
  const held = () => SEARCH.hides[round].filter((i) => since[i] >= 0).length;
  const face = (to: Vector3) => { const p = me()!; p.yaw = Math.atan2(to.x - p.x, to.z - p.z); };

  const interacts: ZoneInteract[] = spots.map(({ kind, mid }, i) => ({
    x: mid.x, z: mid.z, r: 2,
    label: () => (since[i] < 0 && may() ? `Search the ${kind}` : null),
    act() {
      if (since[i] >= 0 || !may()) return;
      since[i] = 0;
      face(mid);
      env.audio.step(kind === "crate" ? "wood" : "grass");
      if (!SEARCH.hides[round].includes(i)) return env.say(IDLE[kind]);
      hold(spots[i].slip, me()!);
      env.audio.pickup();
      env.say(held() < 2 ? "A toll receipt, hidden from the rest. There may be more." : "A second receipt, with the same mark. Nail both over their tally.");
    },
  }));
  for (const { slip } of spots) for (const p of slip) built.set(p, p.before);
  interacts.push({
    x: stand.x, z: stand.z, r: 1.9,
    label: () => (up < 0 && held() === 2 && may() ? "Nail up both receipts" : null),
    act() {
      if (up >= 0 || held() < 2 || !may()) return;
      up = 0;
      face(tally);
      env.audio.clack();
      env.say("Two receipts, one mark. Two paid, and they tallied one cart.");
    },
  });

  const show = (i: number) => {
    const t = Math.max(0, since[i]), k = Math.min(1, t / SEARCH.turn), { move, slip } = spots[i];
    for (const p of move) lay(p, k * k * (3 - 2 * k), 0.12);
    // out of its hiding place, there to be seen, and gone into a pocket
    const s = Math.min(1, Math.max(0, (t - SEARCH.turn * 0.6) / 0.4)) * Math.min(1, Math.max(0, (SEARCH.slip - t) / 0.25));
    for (const p of slip) lay(p, SEARCH.hides[round].includes(i) ? s : 0, 0.1);
  };
  const pin = () => { for (const p of nailed) lay(p, Math.min(1, Math.max(0, up) / SEARCH.nail), 0); };

  return {
    interacts,
    /** He has both receipts and has not nailed them up: that comes before anything else at the table. */
    get ready() { return up < 0 && held() === 2; },
    tend(root: Object3D, dt: number) {
      if (found !== root) {
        found = root;
        ready = find(root, all);
        spots.forEach((_, i) => since[i] >= 0 && show(i));
        if (up >= 0) pin();
      }
      const p = me();
      if ((up >= 0 || since.some((t) => t >= 0)) && p && Math.hypot(p.x - fire.x, p.z - fire.z) > SEARCH.gone && back(fire, SEARCH.camp)) {
        since.fill(-1);
        for (const [p, n] of built) p.before = n;
        up = -1;
        spots.forEach((_, i) => show(i));
        pin();
        round = (round + 1) % SEARCH.hides.length;
        return;
      }
      spots.forEach((_, i) => {
        if (since[i] < 0 || since[i] >= SEARCH.slip) return;
        since[i] = Math.min(SEARCH.slip, since[i] + dt);
        show(i);
      });
      if (up >= 0 && up < SEARCH.nail) {
        up += dt;
        pin();
      }
    },
  };
}
