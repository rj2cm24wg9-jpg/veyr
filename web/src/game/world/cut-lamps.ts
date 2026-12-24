/**
 * The way back out of the Smugglers' Cut (cutLift.ts draws it): eighteen miners' lanterns on the floor from the lift's
 * ring to the mouth, one for each stroke on the tally. They stand cold until you have knocked and got clear.
 * That is noted with the character on this device: only a picture, and a lost note costs one more knock.
 */
import { CUT_LIFT, CUT_RING, CUT_WAY, CUT_WAY_LENGTH, cutWayPoint } from "../data/caveSketch.ts";
import { CAVE_BY_ID, caveFinds, caveLayout, caveSeams, caveWays, ORE_ROCK } from "../data/caves.ts";
import { distToPolyline } from "../engine/noise.ts";

/** The other end of the lift: a pit head just inside the mouth, off to the side of the way in. */
export const CUT_TOP = { x: -2.15, z: 4.5, yaw: Math.PI / 2 } as const;

/** What the lantern in the cage holds back when the rest goes dark: how far round it you still see, as a part of the picture's height. At the
 *  very darkest nothing but the lantern itself, which is drawn over the dark, because that is when the ride changes ends. */
export const cageLight = (dark: number) => { const k = Math.max(0, Math.min(1, dark)); return 1.5 - 1.08 * k - 0.4 * k ** 8; };

/** Riding once the tins are sent, in seconds from the change of ends: the dark holds on, one knock lands under the floor, and only then does it lift. */
export const UNDERFOOT = { hit: 0.5, lift: 0.75, over: 1.2 } as const;
/** How much of the halfway dark is still held then. */
export const hushAt = (since: number) => Math.max(0, Math.min(1, (UNDERFOOT.over - since) / (UNDERFOOT.over - UNDERFOOT.lift)));
/** How cold the lantern in the cage burns, `t` seconds after that knock: at once, for a good second, and slowly back to amber. */
export const chillAt = (t: number) => { if (t < 0) return 0; const k = Math.max(0, Math.min(1, (t - 1.1) / 1.7)); return Math.min(1, t / 0.08) * (1 - k * k * (3 - 2 * k)); };

export type CutLamp = { x: number; z: number; /** metres back from the lift along the way */ out: number };

/** Nearest the ring first. Beside the way and never in it, changing sides, clear of ore, finds and water. */
export const CUT_LAMPS: readonly CutLamp[] = (() => {
  const def = CAVE_BY_ID.cave_smugglers, L = caveLayout(def), ways = [...caveWays(def), CUT_WAY as [number, number][]];
  const things = [...caveSeams(def).map((s) => ({ ...s, r: ORE_ROCK + 0.4 })), ...caveFinds(def).map((f) => ({ ...f, r: 1.4 }))];
  const fits = (x: number, z: number) => !L.water(x, z) && [[0, 0], [0.35, 0], [-0.35, 0], [0, 0.35], [0, -0.35]].every(([a, b]) => L.inside(x + a, z + b))
    && things.every((t) => Math.hypot(t.x - x, t.z - z) > t.r) && ways.every((w) => distToPolyline(x, z, w) > 0.8);
  const out: CutLamp[] = [], first = CUT_RING.r + 1.6, last = CUT_WAY_LENGTH - 0.6;
  let side = 1;
  for (let i = 0; i < 18; i++) {
    const want = first + (last - first) * i / 17;
    search: for (const slip of [0, 0.5, -0.5, 1, -1, 1.5, -1.5]) for (const off of [1.35, 1.1, 0.9]) for (const e of [side, -side]) {
      const d = Math.min(last, Math.max(first, want + slip)), s = CUT_WAY_LENGTH - d, [x, z] = cutWayPoint(s), [a, b] = cutWayPoint(Math.max(0, s - 0.5)), [p, q] = cutWayPoint(s + 0.5);
      const len = Math.hypot(p - a, q - b), lx = x - (q - b) / len * off * e, lz = z + (p - a) / len * off * e;
      if (!fits(lx, lz)) continue;
      out.push({ x: lx, z: lz, out: d });
      side = -e;
      break search;
    }
  }
  return out;
})();

/** One more than the tally has men: a small lamp by the way out, which catches the first time you come back up to it. */
export const CUT_LAST = { x: 1.7, z: 3.2 } as const;

/** The wage box beside it, which is one of the cave's caches. It is shut until the small lamp catches. */
export const CUT_BOX = (() => { const f = caveFinds(CAVE_BY_ID.cave_smugglers).find((f) => f.id === "c_cave_smugglers_share")!; return { id: f.id, x: f.x, z: f.z, r: 0.5, reach: 2.2 }; })();
/** Where the shut lid is tried from: always a little nearer to you than the box itself, so that it is what you are offered. */
export const lidAt = (x: number, z: number): [number, number] => { const dx = x - CUT_BOX.x, dz = z - CUT_BOX.z, d = Math.hypot(dx, dz) || 1, k = Math.min(0.35, d * 0.5) / d; return [CUT_BOX.x + dx * k, CUT_BOX.z + dz * k]; };

/** The signal chain by the pit head at the mouth. Pulled, it sends the cage down with nobody in it. */
export const CUT_CHAIN = { x: -1.25, z: 2.45, yaw: 1.2 } as const;
/** What comes back up in it: a lunch tin for each man on the board, nine a side, and one more by itself between them. About the cage's foot, open side +z. */
export const CUT_TINS: readonly { x: number; y: number; z: number; yaw: number; size: number }[] = [
  ...Array.from({ length: 18 }, (_, i) => { const k = i % 9, side = i < 9 ? -1 : 1; return { x: side * (k < 5 ? 0.62 : 0.33), y: 0.1 + (k % 5) * 0.215, z: 0.12 + 0.02 * Math.sin(i * 3.1), yaw: 0.12 * Math.sin(i * 4.7), size: 1.35 }; }),
  { x: 0, y: 0.1, z: 0.3, yaw: -0.4, size: 0.95 },
];
/** The cage's trip with nobody in it: seconds going down, out of sight, and coming up; and how far it goes. */
export const TRIP = { down: 3, below: 2.8, up: 3.6, deep: 3.4 } as const;
/** How far under its place the cage is, `t` seconds into a trip. */
export const tripAt = (t: number) => {
  const k = t < TRIP.down ? t / TRIP.down : 1 - (t - TRIP.down - TRIP.below) / TRIP.up, c = Math.max(0, Math.min(1, k));
  return TRIP.deep * c * c * (3 - 2 * c);
};

/** A pull on the cable: seconds between them (longer once there is an answer to wait for), metres a second in, between knocks, the hush after the third, and metres a second back. */
export const PULL = { every: 9, answered: 12, run: 15, gap: 0.36, hush: 1, back: 21 } as const;
/** Seconds into a pull that the far end answers it: three knocks, a hush, and one knock more than there should be. */
export const ANSWER = CUT_WAY_LENGTH / PULL.run + 3 * PULL.gap + PULL.hush;
/** How near the cage at the far landing you can ask to ride: a step back from the kerb is still near enough. */
export const CUT_REACH = 3;
/** The rail at the far landing, round the corner from where you step off and from the board: knock here and there is no cable for it to run down first. */
export const CUT_RAIL = { x: CUT_LIFT.x + 0.95, z: CUT_LIFT.z + 1.6, r: 0.75 } as const;
/** How far the cage is thrown up its rope, `t` seconds after the answer strikes it from beneath: one jump, and smaller ones as it settles. */
export const hopAt = (t: number) => (t < 0 || t > 1.6 ? 0 : 0.34 * Math.exp(-t * 2.6) * Math.abs(Math.sin(t * 7.5)));
/** Where on the cable the answer is, metres in from the mouth, `t` seconds into the pull. Before it starts it is nowhere near. */
export const answerAt = (t: number) => (t < ANSWER ? 999 : CUT_WAY_LENGTH - (t - ANSWER) * PULL.back);

/** What went out by it, time and again: prints beside the lamps, from the ring to the daylight. `yaw` is the way they go. */
export const CUT_PRINTS: readonly { x: number; z: number; yaw: number; out: number }[] = (() => {
  const L = caveLayout(CAVE_BY_ID.cave_smugglers), out: { x: number; z: number; yaw: number; out: number }[] = [];
  const end = [0, 6], stop = [0.75, 1.4], tail = Math.hypot(stop[0] - end[0], stop[1] - end[1]);
  const at = (d: number): readonly [number, number] => {
    const k = (d - CUT_WAY_LENGTH) / tail;
    return k <= 0 ? cutWayPoint(CUT_WAY_LENGTH - d) : [end[0] + (stop[0] - end[0]) * k, end[1] + (stop[1] - end[1]) * k];
  };
  for (let i = 0, d = CUT_RING.r + 0.5; d < CUT_WAY_LENGTH + tail; i++, d += 0.42) {
    const [a, b] = at(d - 0.6), [c, e] = at(d + 0.6), len = Math.hypot(c - a, e - b) || 1, [x, z] = at(d);
    const off = 0.4 * Math.sin(d * 0.23) + (i % 2 ? 0.13 : -0.13), px = x + (e - b) / len * off, pz = z - (c - a) / len * off;
    if (L.inside(px, pz) && !L.water(px, pz)) out.push({ x: px, z: pz, yaw: Math.atan2(c - a, e - b), out: Math.min(d, CUT_WAY_LENGTH) });
  }
  return out;
})();

const key = () => "veyrmarch.cutlift." + (localStorage.getItem("veyrmarch.char") ?? "local");
/** Whose lift it is: another character on the same page has their own to earn. */
export const whose = () => { try { return key(); } catch { return ""; } };
/** Whether this character has knocked and got clear. */
export const stoodClear = () => { try { return localStorage.getItem(key()) === "clear"; } catch { return false; } };
export const noteClear = () => { try { localStorage.setItem(key(), "clear"); } catch { /* storage unavailable: lit until the cave is left */ } };
/** Whether they have ridden it and heard the other cage knock back. Kept beside the first, so a note from before this one still reads. */
export const heardKnocks = () => { try { return localStorage.getItem(key() + ".knocks") === "heard"; } catch { return false; } };
export const noteKnocks = () => { try { localStorage.setItem(key() + ".knocks", "heard"); } catch { /* storage unavailable: on the board until the cave is left */ } };
/** Whether they have sent the tins on. Until then the chain will bring them up again. */
export const sentTins = () => { try { return localStorage.getItem(key() + ".tins") === "sent"; } catch { return false; } };
export const noteTins = () => { try { localStorage.setItem(key() + ".tins", "sent"); } catch { /* storage unavailable: on the board until the cave is left */ } };
