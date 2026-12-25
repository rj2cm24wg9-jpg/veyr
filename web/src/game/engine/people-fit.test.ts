import test from "node:test";
import assert from "node:assert/strict";
import { PEOPLE, type PersonId } from "../cast.ts";
import { BODY, SUITS } from "./people-cut.ts";
import { behind, drawIn, layOver, letOut, reach, standIn, type Cloth, type Limb } from "./people-fit.ts";
import { readPeopleFile, type FilePart, type PeopleFile } from "./people-files.ts";

const FITS = ["hallam", "edric", "aldric", "corin", "isolde"], COLS = 24, B = BODY, TROUSERS = [B.thigh, B.knee], LETTERS = Object.keys(SUITS);
const files = new Map<string, Promise<PeopleFile>>();
const read = (f: string) => files.get(f) ?? files.set(f, readPeopleFile(f)).get(f)!;
/** A part as the game keeps it: points four apart, on one person. */
function cloth(p: FilePart, who?: PersonId): Cloth & { unit: number } {
  const shift = who && p.shifts[FITS.indexOf(who)], position = new Int16Array(p.count * 4);
  for (let i = 0; i < p.count; i++) for (let c = 0; c < 3; c++) position[i * 4 + c] = p.position[i * 3 + c] + (shift ? shift[i * 3 + c] : 0);
  return { position, section: p.section, index: p.index, unit: p.unit };
}
const again = <T extends Cloth>(c: T): T => ({ ...c, position: c.position.slice() });
const limb = (f: PeopleFile, side: "Left" | "Right", from: string, to: string): Limb => ({ from: f.at[f.joints.indexOf(side + from)] as unknown as Limb["from"], to: f.at[f.joints.indexOf(side + to)] as unknown as Limb["to"], side: side === "Left" ? 1 : -1 });
/** Of the places where both are, from the joint down: at how many in a hundred `inner` reaches 3 mm or more past `outer`, and how far on average, in mm. `leg`: without what faces the other leg, which nobody sees. */
function through(outer: Cloth, over: number[], inner: Cloth, under: number[], unit: number, l: Limb, leg = false) {
  const O = reach(outer, unit, over, l), I = reach(inner, unit, under, l), out: number[] = [];
  I.forEach((r, e) => { if (r && O[e] && Math.floor(e / COLS) >= 8 && !(leg && e % COLS >= 13 && e % COLS < 23)) out.push(Math.max(0, r - O[e]) * 1000); });
  const n = Math.max(1, out.length);
  return { share: (out.filter((d) => d > 3).length / n) * 100, mean: out.reduce((a, b) => a + b, 0) / n };
}
const says = (t: { share: number; mean: number }) => `${t.share.toFixed(1)} % of it shows, ${t.mean.toFixed(2)} mm on average`;
const moved = (a: Cloth, b: Cloth, i: number) => Math.hypot(...[0, 1, 2].map((c) => a.position[i * 4 + c] - b.position[i * 4 + c]));

for (const light of [false, true]) test(`every breastplate's skirt clears the wearer's own trousers${light ? ", in the light versions too" : ""}`, async () => {
  const tail = light ? "_a_lod1.glb" : "_a.glb";
  let before = 0;
  for (const who of PEOPLE) {
    const file = await read(`shared_player_${who}${tail}`), body = cloth(file.parts.find((p) => p.name === "body")!);
    for (const letter of LETTERS) {
      const suit = cloth((await read(`shared_armour_${SUITS[letter].id}${tail}`)).parts[0], who), out = again(suit), unit = suit.unit;
      for (const side of ["Left", "Right"] as const) {
        const l = limb(file, side, "UpLeg", "Leg");
        before = Math.max(before, through(suit, [10], body, TROUSERS, unit, l, true).share);
        letOut(out, [10], body, TROUSERS, unit, l, light ? 0.01 : 0.006);
        const after = through(out, [10], body, TROUSERS, unit, l, true);
        assert.ok(after.share < 1 && after.mean < 0.25, `${who} in ${SUITS[letter].id}, ${side}: ${says(after)}`);
      }
      const hip = limb(file, "Left", "UpLeg", "Leg").from[1];
      for (let i = 0; i < suit.section.length; i++) {
        const d = moved(suit, out, i) * unit;
        if (suit.section[i] !== 10 || suit.position[i * 4 + 1] * unit > hip + 0.05) assert.equal(d, 0, "only the skirt moves");
        else assert.ok(d < 0.08, `${who} in ${SUITS[letter].id}: a point moved ${(d * 100).toFixed(1)} cm`);
      }
    }
  }
  assert.ok(before > 10, `left as they are, the worst of them would show ${before.toFixed(0)} %: that is what this is for`);
});

const LONG = ["edric", "isolde"];
for (const light of [false, true]) test(`long hair falls over the back of every breastplate${light ? ", in the light versions too" : ""}`, async () => {
  const tail = light ? "_a_lod1.glb" : "_a.glb", rows = 20;
  let worst = 0;
  for (const who of PEOPLE) {
    const file = await read(`shared_player_${who}${tail}`), own = cloth(file.parts.find((p) => p.name === "hair")!), unit = own.unit, neck = file.at[file.joints.indexOf("Neck")][1];
    for (const letter of LETTERS) {
      const suit = cloth((await read(`shared_armour_${SUITS[letter].id}${tail}`)).parts[0], who), out = again(own);
      layOver(out, [B.hair], suit, [10, 11], unit, neck + 0.12, 0.022);
      // what ends on the head is no part of this: pulled over the plate it would stand off the nape like the peak of a cap
      if (!LONG.includes(who)) { assert.deepEqual(out.position, own.position, `${who}'s short hair in ${SUITS[letter].id}`); continue; }
      // of the places on the back where hair and breastplate both are, how many the plate swallows
      const plate = behind(suit, unit, [10, 11], neck + 0.12, rows), under = (c: Cloth) => {
        const hair = behind(c, unit, [B.hair], neck + 0.12, rows), both = [...hair].map((z, e) => (z > -Infinity && plate[e] > -Infinity ? plate[e] - z : null)).filter((d) => d !== null);
        return (both.filter((d) => d > 0.003).length / Math.max(1, both.length)) * 100;
      };
      worst = Math.max(worst, under(own));
      assert.ok(under(out) < 3, `${who} in ${SUITS[letter].id}: ${under(out).toFixed(1)} % of the hair on the back is in the plate`);
      for (let i = 0; i < own.section.length; i++) {
        const d = moved(own, out, i) * unit;
        if (own.section[i] !== B.hair || own.position[i * 4 + 1] * unit > neck + 0.14) assert.equal(d, 0, "only what hangs below the head moves");
        else assert.ok(d < 0.15, `${who} in ${SUITS[letter].id}: a point moved ${(d * 100).toFixed(1)} cm`);
      }
    }
  }
  assert.ok(worst > 50, `left as it is, ${worst.toFixed(0)} % of the hair would be gone: that is what this is for`);
});

test("trousers go into tall boots, and sleeves into gauntlets", async () => {
  for (const who of PEOPLE) {
    const file = await read(`shared_player_${who}_a.glb`), own = cloth(file.parts.find((p) => p.name === "body")!), unit = own.unit;
    for (const letter of LETTERS) {
      const suit = cloth((await read(`shared_armour_${SUITS[letter].id}_a.glb`)).parts[0], who);
      for (const side of ["Left", "Right"] as const) {
        const fits: [string, number[], number[], Limb, number][] = [["sleeve", [B.cuffed], [20, 21], limb(file, side, "ForeArm", "Hand"), 0.006]];
        if (SUITS[letter].tall) fits.push(["trousers", [B.thigh, B.knee, B.shin], [40], limb(file, side, "Leg", "Foot"), 0.012]);
        for (const [what, under, over, l, gap] of fits) {
          const c = again(own);
          drawIn(c, under, suit, over, unit, l, gap);
          const after = through(suit, over, c, under, unit, l);
          assert.ok(after.share < 1.5 && after.mean < 0.15, `${who}'s ${what} in ${SUITS[letter].id}, ${side}: ${says(after)}`);
          for (let i = 0; i < c.section.length; i++) if (!under.includes(c.section[i])) assert.equal(moved(c, own, i), 0, "nothing else moves");
        }
      }
    }
  }
});

test("a boot's shaft stands down into a plate shoe, and keeps its upper end", async () => {
  const file = await read("shared_player_edric_a.glb"), own = cloth(file.parts.find((p) => p.name === "body")!), c = again(own), unit = own.unit, shaft = [...own.section.keys()].filter((i) => own.section[i] === B.shaft);
  const height = (q: Cloth) => shaft.map((i) => q.position[i * 4 + 1] * unit), was = height(own);
  for (const side of [1, -1] as const) standIn(c, [B.shaft], unit, side, 0.02);
  assert.ok(Math.min(...was) > 0.05 && Math.abs(Math.min(...height(c)) - 0.02) < 0.001);
  assert.equal(Math.max(...height(c)), Math.max(...was));
  height(c).forEach((y, i) => assert.ok(y <= was[i] + 1e-6, "nothing goes up"));
});

test("a skirt already clear of what is under it stays as it is", async () => {
  const file = await read("shared_player_corin_a.glb"), body = cloth(file.parts.find((p) => p.name === "body")!), l = limb(file, "Left", "UpLeg", "Leg");
  // a wide bell of cloth round the leg, 25 cm out
  const position: number[] = [], index: number[] = [];
  for (let y = 0; y < 10; y++) for (let x = 0; x < 24; x++) position.push(Math.round((l.from[0] + 0.25 * Math.sin((x / 24) * 2 * Math.PI)) / body.unit), Math.round((l.from[1] - y * 0.04) / body.unit), Math.round((l.from[2] + 0.25 * Math.cos((x / 24) * 2 * Math.PI)) / body.unit), 0);
  for (let y = 0; y < 9; y++) for (let x = 0; x < 24; x++) { const a = y * 24 + x, b = y * 24 + ((x + 1) % 24); index.push(a, b, a + 24, b, b + 24, a + 24); }
  const bell: Cloth = { position: Int16Array.from(position), section: new Uint8Array(position.length / 4).fill(10), index }, out = again(bell);
  letOut(out, [10], body, TROUSERS, body.unit, l, 0.006);
  assert.deepEqual(out.position, bell.position);
});

test("a leg piece goes in round the hips under the wearer's own tunic, and nowhere else", async () => {
  for (const who of PEOPLE) {
    const file = await read(`shared_player_${who}_a.glb`), own = cloth(file.parts.find((p) => p.name === "body")!), unit = own.unit, [, y, z] = file.at[file.joints.indexOf("LeftUpLeg")], hips: Limb = { from: [0, y + 0.14, z], to: [0, y, z], side: 0 };
    for (const letter of LETTERS) {
      const suit = cloth((await read(`shared_armour_${SUITS[letter].id}_a.glb`)).parts[0], who), legs = again(suit);
      drawIn(legs, [30], own, [B.tunic], unit, hips, 0.018, 0.12);
      const O = reach(own, unit, [B.tunic], hips), I = reach(legs, unit, [30], hips);
      // from the belt to the hip joint, row by row of two centimetres
      for (let row = 6; row < 13; row++) for (let col = 0; col < COLS; col++) { const o = O[row * COLS + col], i = I[row * COLS + col]; assert.ok(!o || !i || i < o + 0.003, `${who} in ${SUITS[letter].id}: ${((i - o) * 1000).toFixed(1)} mm out, row ${row}, ${col * 15} degrees round`); }
      for (let i = 0; i < suit.section.length; i++) if (moved(suit, legs, i)) assert.ok(suit.section[i] === 30 && suit.position[i * 4 + 1] * unit > y - 0.121, "only the top of the leg piece moves");
    }
  }
});
