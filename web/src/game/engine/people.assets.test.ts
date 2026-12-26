import test from "node:test";
import assert from "node:assert/strict";
import { existsSync } from "node:fs";
import { PEOPLE } from "../cast.ts";
import { ITEMS } from "../content.ts";
import { suitCode } from "../play/wardrobe.ts";
import { BODY, SLOT_SECTIONS, SUITS, cutFor } from "./people-cut.ts";
import { Shell, placed, readPeopleFile, wronglyMarked, type FilePart, type PeopleFile } from "./people-files.ts";
import { underHair } from "./people.ts";

/** The order the shifts are stored in; people.ts picks one by its place, so a file in another order dresses everyone wrongly. */
const FITS = ["hallam", "edric", "aldric", "corin", "isolde"], SETS = Object.values(SUITS), GRID = 12288;
const name = (kind: string, id: string, light: boolean) => `shared_${kind}_${id}_a${light ? "_lod1" : ""}.glb`;
const people: PeopleFile[] = [], suits: PeopleFile[] = [];
for (const light of [false, true]) {
  for (const id of PEOPLE) people.push(await readPeopleFile(name("player", id, light)));
  for (const { id } of SETS) suits.push(await readPeopleFile(name("armour", id, light)));
}
const light = (f: PeopleFile) => f.file.includes("_lod1"), triangles = (f: PeopleFile) => f.parts.reduce((n, p) => n + p.index.length / 3, 0);

test("five people and nine suits, each near and far", () => {
  assert.deepEqual([...PEOPLE].sort(), [...FITS].sort());
  assert.deepEqual([people.length, suits.length], [10, 18]);
  for (const f of people) assert.deepEqual(f.parts.map((p) => p.name).sort(), ["body", "hair"], f.file);
  for (const f of suits) assert.equal(f.parts.length, 1, `${f.file} is one draw`);
});

test("everyone hangs on the same 52 joints in the same order", () => {
  const [first] = people;
  assert.equal(first.joints.length, 52);
  assert.equal(new Set(first.joints).size, 52);
  assert.equal(first.parent.filter((p) => p < 0).length, 1, "one root");
  for (const f of people) {
    assert.deepEqual(f.joints, first.joints, f.file);
    assert.deepEqual(f.parent, first.parent, f.file);
    assert.deepEqual(f.turned, [], `${f.file}: joints rest without rotation or scale`);
    // the stored inverse takes a whole-number point to metres from its joint
    f.inverse.forEach((m, j) => {
      const unit = m[0];
      assert.ok(Math.abs(unit * GRID - 1) < 1e-4, `${f.file} ${f.joints[j]}: the grid`);
      for (let c = 0; c < 3; c++) assert.ok(Math.abs(m[12 + c] + f.at[j][c]) < 1e-4, `${f.file} ${f.joints[j]}: bound where it rests`);
    });
  }
});

test("near and far are one person: their joints rest in the same places", () => {
  for (const f of people.slice(0, 5)) {
    const far = people.find((g) => g.file === f.file.replace(".glb", "_lod1.glb"))!;
    f.at.forEach((p, j) => p.forEach((v, c) => assert.ok(Math.abs(v - far.at[j][c]) < 1e-4, `${f.file} ${f.joints[j]}`)));
  }
});

test("colours are marked as colours, and shine and bumps as numbers", () => {
  for (const f of [...people, ...suits]) assert.deepEqual(wronglyMarked(f.file), []);
});

test("every suit carries five shapes, in the order the game reads them", () => {
  for (const f of suits) {
    const [p] = f.parts;
    assert.deepEqual(p.shiftNames, FITS, f.file);
    assert.equal(p.shifts.length, 5, f.file);
    for (const [i, s] of p.shifts.entries()) {
      assert.equal(s.length, p.position.length, f.file);
      assert.ok(s.some((v) => v !== 0), `${f.file}: ${FITS[i]}'s shape is not empty`);
    }
    assert.equal(new Set(p.shifts.map((s) => s.join())).size, 5, `${f.file}: no two people share a shape`);
  }
});

/** The longest side of any triangle, in metres. A coordinate that ran past the end of its 16 bits comes out 5.3 m away. */
function longest(p: FilePart, at: Float64Array) {
  let most = 0;
  for (let t = 0; t < p.index.length; t += 3) for (let k = 0; k < 3; k++) {
    const a = p.index[t + k] * 3, b = p.index[t + ((k + 1) % 3)] * 3;
    most = Math.max(most, Math.hypot(at[a] - at[b], at[a + 1] - at[b + 1], at[a + 2] - at[b + 2]));
  }
  return most;
}
test("points are whole numbers on the grid, and none has wrapped round", () => {
  for (const f of [...people, ...suits]) for (const p of f.parts) {
    assert.ok(p.position instanceof Int16Array, `${f.file} ${p.name}: whole numbers`);
    assert.ok(Math.abs(p.unit * GRID - 1) < 1e-4, `${f.file} ${p.name}: 1/${GRID} m`);
    for (const [i, s] of [null, ...p.shifts].entries()) {
      const who = `${f.file} ${p.name} ${i ? FITS[i - 1] : "as stored"}`;
      if (s) {
        assert.ok(s instanceof Int16Array, who);
        // the game adds the two up in 16 bits
        assert.ok(p.position.every((v, k) => Math.abs(v + s[k]) <= 32767), `${who}: the sum fits`);
      }
      const at = placed(p, i - 1);
      for (let k = 0; k < at.length; k += 3) if (Math.abs(at[k]) > 1 || at[k + 1] < -0.05 || at[k + 1] > 2.25 || Math.abs(at[k + 2]) > 0.6) assert.fail(`${who}: a point at ${[...at.slice(k, k + 3)].map((v) => v.toFixed(2))}`);
      const side = longest(p, at);
      assert.ok(side < 1, `${who}: a triangle ${side.toFixed(2)} m long`);
    }
  }
});

test("every point hangs on joints there are, with its whole weight", () => {
  for (const f of [...people, ...suits]) for (const p of f.parts) {
    assert.ok(p.joints.every((j) => j < 52), `${f.file} ${p.name}`);
    for (let i = 0; i < p.weights.length; i += 4) assert.equal(p.weights[i] + p.weights[i + 1] + p.weights[i + 2] + p.weights[i + 3], 255, `${f.file} ${p.name}, point ${i / 4}`);
    assert.ok(p.index.every((v) => v < p.count), `${f.file} ${p.name}: triangles of points there are`);
  }
});

test("a phone can carry them: triangle limits", () => {
  // the light versions as they first shipped, and five per cent
  const most = (f: PeopleFile) => (people.includes(f) ? (light(f) ? 6900 : 16000) : light(f) ? 5320 : 13000);
  for (const f of [...people, ...suits]) assert.ok(triangles(f) <= most(f), `${f.file}: ${triangles(f)} triangles, at most ${most(f)}`);
});

test("sections: every piece ends cleanly, and every piece the table promises is in the file", () => {
  const has = (p: FilePart) => new Set(Array.from(p.index, (v) => p.section[v]));
  // two sections of one slot are always drawn together, so a suit's triangle may lie across them
  const slot = (s: number) => SLOT_SECTIONS.findIndex((of) => (of as readonly number[]).includes(s));
  for (const f of [...people, ...suits]) for (const p of f.parts) {
    const at = placed(p);
    let torn = 0, far = 0;
    for (let t = 0; t < p.index.length; t += 3) {
      const v = [0, 1, 2].map((k) => p.index[t + k]), [a, b, c] = v.map((i) => (suits.includes(f) ? slot(p.section[i]) : p.section[i]));
      if (a === b && a === c) continue;
      torn++;
      for (let k = 0; k < 3; k++) far = Math.max(far, Math.hypot(...[0, 1, 2].map((d) => at[v[k] * 3 + d] - at[v[(k + 1) % 3] * 3 + d])));
    }
    assert.equal(torn, 0, `${f.file} ${p.name}: ${torn} triangles across two pieces, up to ${far.toFixed(3)} m: spikes in a mixed outfit`);
  }
  for (const f of people) {
    const all = new Set(f.parts.flatMap((p) => [...has(p)])), beard = /edric|aldric/.test(f.file);
    for (const [k, s] of Object.entries(BODY)) assert.equal(all.has(s), k !== "beard" || beard, `${f.file}: ${k}`);
  }
  for (const f of suits) {
    const suit = SETS.find((s) => f.file === name("armour", s.id, light(f)))!, all = has(f.parts[0]);
    SLOT_SECTIONS.forEach((of, i) => assert.ok(of.some((s) => all.has(s)), `${f.file}: slot ${i} is not empty`));
    for (const s of all) assert.ok(SLOT_SECTIONS.some((of) => (of as readonly number[]).includes(s)), `${f.file}: section ${s} belongs to a slot`);
    assert.ok(all.has(31) || !suit.greaves, `${f.file}: greaves as the table says`);
  }
});

/** the triangles of some sections of a part, as somebody wears it, ready to be met */
const shell = (p: FilePart, sections: readonly number[], shift = -1) => {
  const index: number[] = [];
  for (let t = 0; t < p.index.length; t += 3) if (sections.includes(p.section[p.index[t]])) index.push(p.index[t], p.index[t + 1], p.index[t + 2]);
  return new Shell(placed(p, shift), index);
};

test("nobody is ever without a leg: any leg piece with any boots is closed all round from hip to ankle", () => {
  // the wearer's own trousers are left out under armour (people-cut.ts), so where nothing drawn is met there is no leg at all
  const open: string[] = [], letters = ["-", ...Object.keys(SUITS)], suit = (l: string, far: boolean) => suits.find((f) => f.file === name("armour", SUITS[l].id, far))!.parts[0];
  for (const far of [false, true]) for (const [i, id] of FITS.entries()) {
    const body = people.find((b) => b.file === name("player", id, far))!, own = body.parts.find((p) => p.name === "body")!;
    // from the middle of the leg outwards, twelve ways, at eleven heights of the thigh and eleven of the shin
    const rays: [number[], number[]][] = [];
    for (const side of ["Left", "Right"]) for (const [from, to, start, end] of [["UpLeg", "Leg", 0.3, 1], ["Leg", "Foot", 0, 0.8]] as const) {
      const a = body.at[body.joints.indexOf(side + from)], b = body.at[body.joints.indexOf(side + to)];
      for (let k = 0; k <= 10; k++) for (let r = 0; r < 12; r++) rays.push([a.map((v, c) => v + (b[c] - v) * (start + ((end - start) * k) / 10)), [Math.sin((r * Math.PI) / 6), 0, Math.cos((r * Math.PI) / 6)]]);
    }
    const met = (s: Shell) => rays.map(([o, d]) => s.hit(o, d, 0.3) !== null);
    const legs = letters.map((l) => (l === "-" ? null : met(shell(suit(l, far), SLOT_SECTIONS[3], i)))), feet = letters.map((l) => (l === "-" ? null : met(shell(suit(l, far), SLOT_SECTIONS[4], i)))), wearer = new Map<string, boolean[]>();
    letters.forEach((l, x) => letters.forEach((b, y) => {
      const bare = cutFor(`---${l}${b}`).body, key = bare.join();
      if (!wearer.has(key)) wearer.set(key, met(shell(own, bare)));
      const holes = rays.filter((_, r) => !legs[x]?.[r] && !feet[y]?.[r] && !wearer.get(key)![r]).length;
      if (holes > rays.length * 0.02) open.push(`${id}${far ? " far" : ""} ---${l}${b}: ${holes} of ${rays.length}`);
    }));
  }
  assert.deepEqual(open, []);
});

test("no boot is hollow from below: a roll and a fall show the soles", () => {
  for (const f of suits) {
    const [p] = f.parts, at = placed(p);
    let sole = 0;
    for (let t = 0; t < p.index.length; t += 3) {
      const [a, b, c] = [0, 1, 2].map((k) => p.index[t + k] * 3);
      if (p.section[a / 3] !== BODY.foot || Math.max(at[a + 1], at[b + 1], at[c + 1]) > 0.05) continue;
      // twice the ground a triangle covers, below nought where it looks down
      sole += Math.max(0, -((at[b + 2] - at[a + 2]) * (at[c] - at[a]) - (at[b] - at[a]) * (at[c + 2] - at[a + 2]))) / 2;
    }
    assert.ok(sole > 0.03, `${f.file}: ${(sole * 1e4).toFixed(0)} square centimetres of sole under two feet`);
  }
});

test("nothing of an open helm is drawn over its wearer's eyes", () => {
  // armour is drawn a centimetre nearer than it lies (`lift`), so what runs behind the eyes counts as well: the cloth of a hood once filled their corners
  const NEARER = 0.01, over: string[] = [];
  for (const [l, { id: set }] of Object.entries(SUITS)) if (l !== "c" && cutFor(`${l}----`).body.includes(BODY.eyes)) for (const far of [false, true]) FITS.forEach((id, i) => {
    const helm = shell(suits.find((f) => f.file === name("armour", set, far))!.parts[0], SLOT_SECTIONS[0], i), body = people.find((f) => f.file === name("player", id, far))!.parts.find((p) => p.name === "body")!, at = placed(body);
    for (const side of [-1, 1]) {
      const eye = [...body.section].flatMap((s, v) => (s === BODY.eyes && at[v * 3] * side > 0 ? [[at[v * 3], at[v * 3 + 1], at[v * 3 + 2]]] : [])), mid = (c: number) => (Math.min(...eye.map((p) => p[c])) + Math.max(...eye.map((p) => p[c]))) / 2;
      const front = Math.max(...eye.map((p) => p[2])), rays = [-0.009, 0, 0.009].flatMap((x) => [-0.004, 0, 0.004].map((y) => [mid(0) + x, mid(1) + y, front + 0.08]));
      const hidden = rays.filter((o) => helm.hit(o, [0, 0, -1], 0.08 + NEARER) !== null).length;
      if (hidden) over.push(`${set}${far ? " far" : ""} on ${id}, ${side > 0 ? "left" : "right"} eye: ${hidden} of ${rays.length}`);
    }
  });
  assert.deepEqual(over, []);
});

test("hair throws a soft shade on the skin beside it, and a beard or open skin has none", () => {
  const four = (p: FilePart) => Int16Array.from({ length: p.count * 4 }, (_, i) => (i % 4 < 3 ? p.position[(i >> 2) * 3 + (i % 4)] : 0));
  for (const f of people) {
    const [body, hair] = ["body", "hair"].map((n) => f.parts.find((p) => p.name === n)!), way = (c: number) => (i: number) => body.normal[i * 3 + c] / 127, at = placed(body);
    const shade = underHair({ position: four(body), section: body.section, shared: { normal: { getX: way(0), getY: way(1), getZ: way(2) } } }, { position: four(hair), section: hair.section, index: hair.index }, body.unit);
    const face = [...body.section.keys()].filter((i) => body.section[i] === BODY.face), z = (i: number) => at[i * 3 + 2], y = (i: number) => at[i * 3 + 1];
    const nose = face.reduce((a, b) => (z(b) > z(a) ? b : a)), top = Math.max(...face.map(y)), brow = face.filter((i) => y(i) > top - 0.02 && z(i) > 0.05);
    assert.ok(shade.every((v) => v >= 0 && v <= 1), f.file);
    assert.ok(shade[nose] < 0.01, `${f.file}: the tip of the nose is in the open`);
    assert.ok(Math.max(...brow.map((i) => shade[i])) > 0.5, `${f.file}: the forehead goes dark under the hair`);
    assert.ok(shade.every((v, i) => v === 0 || ([BODY.face, BODY.neck, BODY.scalp] as number[]).includes(body.section[i])), `${f.file}: skin alone`);
    if (f.file.includes("aldric")) assert.ok(face.every((i) => y(i) > Math.min(...face.map(y)) + 0.03 || shade[i] < 0.01), `${f.file}: the beard on his chin is drawn with its own shade`);
  }
});

test("every piece of armour in the game leads to a suit whose files are there", () => {
  const slots = ["head", "chest", "hands", "legs", "feet"], armour = Object.values(ITEMS).filter((d) => d.kind === "armour" && slots.includes(d.slot));
  assert.ok(armour.length >= 54);
  let drawn = 0;
  for (const it of armour) {
    const letter = suitCode([it])[slots.indexOf(it.slot)];
    // the plain wool is the wearer's own clothes, and the circlet is no suit
    if (it.id === "arm_cloth" || it.id === "arm_home_gold_circlet") continue;
    assert.ok(SUITS[letter], `${it.id} is drawn as "${letter}"`);
    for (const far of [false, true]) assert.ok(existsSync(new URL(`../../../public/models/${name("armour", SUITS[letter].id, far)}`, import.meta.url)), `${it.id}: ${SUITS[letter].id}`);
    drawn++;
  }
  assert.ok(drawn >= 52);
});
