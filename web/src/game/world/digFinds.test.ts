import assert from "node:assert/strict";
import { test } from "node:test";
import { isOre, type Matter } from "../data/strata.ts";
import { DigField, type Cell } from "./digField.ts";
import { Finds } from "./digFinds.ts";

const bounds = { minX: -112, maxX: 236, minZ: -72, maxZ: 212 };
const SIDES = [[1, 0, 0], [-1, 0, 0], [0, 1, 0], [0, -1, 0], [0, 0, 1], [0, 0, -1]] as const;
const land = () => new DigField(() => 12, bounds, () => null, 7);
/** Every block of ground in a slice of the land that `is` true of. */
function* where(f: DigField, is: (c: Cell) => boolean): Generator<Cell> {
  for (let j = 8; j > -30; j--) for (let i = 0; i < 120; i++) for (let l = 0; l < 120; l++) if (is([i, j, l])) yield [i, j, l];
}
const oreAt = (f: DigField, c: Cell) => { const m = f.matter(...c); return m && isOre(m) ? m : null; };
const dig = (f: DigField, finds: Finds, c: Cell, inside = false) => { const was = f.matter(...c) as Matter; assert.ok(f.dig(c), `${c}`); return finds.after(f, c, was, inside); };

test("ore is told of when a blow first lays it bare, once for the whole vein", () => {
  const f = land(), finds = new Finds();
  // plain rock with hidden ore behind it, and more of the vein beyond
  let from: Cell | undefined, ore: Matter | null = null;
  for (const c of where(f, (c) => !!oreAt(f, c))) {
    const plain: Cell = [c[0], c[1] + 1, c[2]], m = oreAt(f, c)!;
    const more = SIDES.some(([x, y, z]) => y < 1 && oreAt(f, [c[0] + x, c[1] + y, c[2] + z]) === m);
    const shut = (n: Cell) => SIDES.every(([x, y, z]) => f.solid(n[0] + x, n[1] + y, n[2] + z));
    if (!f.solid(...plain) || oreAt(f, plain) || !more || !shut(c) || !shut(plain) || SIDES.some(([x, y, z]) => y !== -1 && oreAt(f, [plain[0] + x, plain[1] + y, plain[2] + z]))) continue;
    from = plain; ore = m;
    break;
  }
  assert.ok(from && ore);
  const first = dig(f, finds, from);
  assert.deepEqual(first.vein, { ore, at: [from[0], from[1] - 1, from[2]] });
  // following it: every further block of the same vein comes as no surprise, however far it goes
  const line: Cell[] = [[from[0], from[1] - 1, from[2]]], done = new Set<string>();
  let told = 0;
  while (line.length) {
    const c = line.pop()!;
    if (done.has(c.join())) continue;
    done.add(c.join());
    const r = dig(f, finds, c);
    if (r.vein?.ore === ore) told++;
    for (const [x, y, z] of SIDES) { const n: Cell = [c[0] + x, c[1] + y, c[2] + z]; if (oreAt(f, n) === ore) line.push(n); }
  }
  assert.ok(done.size >= 2);
  assert.equal(told, 0, `${done.size} blocks of ${ore} followed`);
});

test("ore beside a hollow nobody has opened is news like any other", () => {
  const f = land();
  // ore whose only open side is a hollow deep in the rock, come upon from the other side
  let from: Cell | undefined, ore: Cell | undefined;
  for (const c of where(f, (c) => !!oreAt(f, c) && f.depth(...c) > 3)) {
    const open = SIDES.filter(([x, y, z]) => !f.solid(c[0] + x, c[1] + y, c[2] + z)), back = open.length === 1 && open[0], plain: Cell | false = back && [c[0] - back[0], c[1] - back[1], c[2] - back[2]];
    if (!plain || oreAt(f, plain) || SIDES.some(([x, y, z]) => !f.solid(plain[0] + x, plain[1] + y, plain[2] + z) || (plain[0] + x !== c[0] || plain[1] + y !== c[1] || plain[2] + z !== c[2]) && oreAt(f, [plain[0] + x, plain[1] + y, plain[2] + z]))) continue;
    from = plain; ore = c;
    break;
  }
  assert.ok(from && ore, "there is some");
  assert.deepEqual(dig(f, new Finds(), from).vein, { ore: oreAt(f, ore), at: ore });
  f.revert(from, undefined);
  assert.equal(dig(f, new Finds(), from, true).vein, null, "whoever stands in the hollow has seen it");
});

test("breaking into a hollow is told once, and not to somebody already standing in one", () => {
  const f = land();
  let wall: Cell | undefined;
  for (const c of where(f, (c) => f.solid(...c) && f.depth(...c) > 3)) if (!f.solid(c[0] + 1, c[1], c[2]) && f.solid(c[0] - 1, c[1], c[2])) { wall = c; break; }
  assert.ok(wall, "there is a hollow in this land");
  assert.equal(dig(f, new Finds(), wall, true).hollow, null);
  f.revert(wall, undefined);
  const finds = new Finds();
  assert.ok(dig(f, finds, wall).hollow);
  f.revert(wall, undefined);
  assert.equal(dig(f, finds, wall).hollow, null, "it is known now");
  finds.forget();
  f.revert(wall, undefined);
  assert.ok(dig(f, finds, wall).hollow, "another day it is news again");
});

test("what a player dug is not mistaken for a hollow of nature's own", () => {
  const f = land(), finds = new Finds();
  let c: Cell | undefined;
  const whole = (b: Cell) => { for (let i = -2; i <= 4; i++) for (let j = -2; j <= 2; j++) for (let l = -2; l <= 2; l++) if (!f.solid(b[0] + i, b[1] + j, b[2] + l)) return false; return true; };
  for (const b of where(f, whole)) { c = b; break; }
  assert.ok(c);
  assert.equal(dig(f, finds, [c[0] + 2, c[1], c[2]]).hollow, null);
  assert.equal(dig(f, finds, [c[0] + 1, c[1], c[2]]).hollow, null);
  assert.equal(dig(f, finds, c).hollow, null);
});
