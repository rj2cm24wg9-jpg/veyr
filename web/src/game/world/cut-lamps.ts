/**
 * The way back out of the Smugglers' Cut (cutLift.ts draws it): eighteen miners' lanterns on the floor from the lift's
 * ring to the mouth, one for each stroke on the tally. They stand cold until you have knocked and got clear.
 * That is noted with the character on this device: only a picture, and a lost note costs one more knock.
 */
import { CUT_RING, CUT_WAY, CUT_WAY_LENGTH, cutWayPoint } from "../data/caveSketch.ts";
import { CAVE_BY_ID, caveFinds, caveLayout, caveSeams, caveWays, ORE_ROCK } from "../data/caves.ts";
import { distToPolyline } from "../engine/noise.ts";

/** The other end of the lift: a pit head just inside the mouth, off to the side of the way in. */
export const CUT_TOP = { x: -2.15, z: 4.5, yaw: Math.PI / 2 } as const;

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

const key = () => "veyrmarch.cutlift." + (localStorage.getItem("veyrmarch.char") ?? "local");
/** Whose lift it is: another character on the same page has their own to earn. */
export const whose = () => { try { return key(); } catch { return ""; } };
/** Whether this character has knocked and got clear. */
export const stoodClear = () => { try { return localStorage.getItem(key()) === "clear"; } catch { return false; } };
export const noteClear = () => { try { localStorage.setItem(key(), "clear"); } catch { /* storage unavailable: lit until the cave is left */ } };
