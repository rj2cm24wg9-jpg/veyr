/** What a blow of the pick brings to light, each told once: ore nobody could see before, and a hollow nobody had opened. */
import { isOre, MATTER, type Matter } from "../data/strata.ts";
import type { Cell, DigField } from "./digField.ts";

const SIDES = [[1, 0, 0], [-1, 0, 0], [0, 1, 0], [0, -1, 0], [0, 0, 1], [0, 0, -1]] as const;
/** Ore of one kind no further off than this is the same vein, and a hollow the same hollow. */
const VEIN = 6, HOLLOW = 20;
const near = (a: Cell, b: Cell, r: number) => Math.hypot(a[0] - b[0], a[1] - b[1], a[2] - b[2]) < r;
export type Find = { ore: Matter; at: Cell } | null;

export class Finds {
  private veins: { ore: Matter; at: Cell }[] = [];
  private hollows: Cell[] = [];
  forget() { this.veins = []; this.hollows = []; }

  /** Follows a vein as it is dug, however far it leads. Was it known already? */
  private known(ore: Matter, at: Cell) {
    const v = this.veins.find((o) => o.ore === ore && near(o.at, at, VEIN));
    if (v) v.at = at; else this.veins.push({ ore, at });
    return !!v;
  }
  /** The block at `c`, which held `was`, has just been dug. `inside`: the miner stands in one of nature's own hollows already. */
  after(f: DigField, c: Cell, was: Matter, inside: boolean): { vein: Find; hollow: "passage" | "cavern" | null } {
    let vein: Find = null, hollow: Cell | null = null;
    // a hollow nobody has opened hides what borders on it as well as rock does
    const shut = (a: number, b: number, d: number) => f.solid(a, b, d) || (!inside && f.change(a, b, d) === undefined && f.depth(a, b, d) > 1);
    if (isOre(was)) this.known(was, c);
    for (const [x, y, z] of SIDES) {
      const n: Cell = [c[0] + x, c[1] + y, c[2] + z], m = f.matter(...n);
      if (m && isOre(m)) {
        const hid = SIDES.every(([i, j, l]) => i === -x && j === -y && l === -z || shut(n[0] + i, n[1] + j, n[2] + l));
        if (!this.known(m, n) && hid && (!vein || MATTER[m].tier > MATTER[vein.ore].tier)) vein = { ore: m, at: n };
      } else if (!m && !inside && f.change(...n) === undefined && f.depth(...n) > 1) hollow = n;
    }
    if (!hollow || this.hollows.some((h) => near(h, hollow!, HOLLOW))) return { vein, hollow: null };
    this.hollows.push(hollow);
    let open = 0;
    for (let i = -4; i <= 4; i++) for (let j = -3; j <= 3; j++) for (let l = -4; l <= 4; l++) if (!f.solid(hollow[0] + i, hollow[1] + j, hollow[2] + l)) open++;
    return { vein, hollow: open > 150 ? "cavern" : "passage" };
  }
}
