import assert from "node:assert/strict";
import { test } from "node:test";
import { readFileSync } from "node:fs";
import { BUILD, piecePoint, snapPiece, emptyHomestead } from "../systems/homestead.ts";
import { readFileSync as read } from "node:fs";
import { BED_PROMPTS, bedWords, NIGHT, SLEPT_WORDS, cueSpot, indoorsAt, walledOff, FURNITURE, furnitureGeometry, indoorsOf, isDay, isFurniture, MADE_ON_LOW, morningPieces, wakeWatch } from "./homestead-furniture.ts";

test("the chest and bench stand on the floor, inside what stops a walker, and stay cheap", () => {
  for (const kind of FURNITURE) {
    const geo = furnitureGeometry(kind);
    geo.computeBoundingBox();
    const { min, max } = geo.boundingBox!;
    const [, , width, depth] = BUILD[kind].collision![0];
    assert.ok(Math.abs(min.y) < 0.005, `${kind} stands on the floor: ${min.y}`);
    assert.ok(max.x - min.x > width - 0.15 && max.x - min.x < width + 0.05, `${kind} is as wide as it stops you: ${max.x - min.x}`);
    assert.ok(max.z - min.z > depth - 0.15 && max.z - min.z < depth + 0.05, `${kind} is as deep as it stops you: ${max.z - min.z}`);
    assert.ok(max.y < 1.1, `${kind} can be seen over: ${max.y}`);
    assert.ok(geo.attributes.position.count / 3 < 1000, `${kind} triangles: ${geo.attributes.position.count / 3}`);
  }
});

test("only the chest and bench are made furniture, and Low's full ones stay a small part of its triangles", () => {
  assert.ok(isFurniture("chest") && isFurniture("bench") && !isFurniture("bed") && !isFurniture("wall"));
  const full = FURNITURE.reduce((sum, kind) => sum + MADE_ON_LOW * furnitureGeometry(kind).attributes.position.count / 3, 0);
  assert.ok(full < 30_000, `${full} triangles`);
});

/** The direction to the sun as Game.ts lights it, from the hour and its elevation in TIME_KEYS. */
function sunAt(hour: number, elevation: number) {
  const azi = (hour - 6) / 14 * Math.PI, el = elevation * Math.PI / 180;
  const v = [Math.cos(azi) * Math.cos(el), Math.sin(el), -Math.sin(azi) * Math.cos(el) - 0.25];
  const n = Math.hypot(...v);
  return v.map((q) => q / n);
}
const MORNING = sunAt(6.6, 7.4);

test("waking is noticed with the light easing as the game eases it, from any hour a bed can be slept in", () => {
  for (const [hour, elevation] of [[19, 6.2], [23, -15.9], [2, -14.4], [5.5, -1.8]]) {
    for (const dt of [1 / 120, 1 / 30, 0.05]) {
      const woken = wakeWatch(), dir = sunAt(hour, elevation);
      let woke = 0, t = 0;
      const frame = () => { if (woken({ x: dir[0], y: dir[1] }, t += dt)) woke++; };
      frame();
      for (let i = 0; i < 400; i++) {
        const k = 1 - Math.exp(-dt * 3);
        dir.forEach((q, a) => { dir[a] = q + (MORNING[a] - q) * k; });
        const n = Math.hypot(...dir);
        dir.forEach((q, a) => { dir[a] = q / n; });
        frame();
      }
      assert.equal(woke, 1, `from ${hour} at ${dt}s a frame`);
    }
  }
});

test("a dawn watched, a game just loaded and a day's rest are not a night slept through", () => {
  const dawn = wakeWatch();
  // five in the morning to nine, at the realm's 90 seconds an hour
  for (let t = 0; t <= 360; t++) {
    const hour = 5 + t / 90, elevation = hour < 6.2 ? -6 + (hour - 5) / 1.2 * 10 : 4 + (hour - 6.2) / 1.4 * 12;
    const [x, y] = sunAt(hour, elevation);
    assert.ok(!dawn({ x, y }, t), `woke at ${hour}`);
  }
  assert.ok(!wakeWatch()({ x: MORNING[0], y: MORNING[1] }, 1), "just loaded");
  const rest = wakeWatch();
  for (const [hour, el, t] of [[10, 35, 0], [12, 55, 1]]) { const [x, y] = sunAt(hour, el); assert.ok(!rest({ x, y }, t)); }
  assert.ok(!isDay(0.05) && isDay(0.13));
});

test("daylight falls on the roofed, floored side of an outer doorway, and on neither side of an inner one", () => {
  const plot = emptyHomestead();
  const door = snapPiece("doorway", 52, 35, 0), at = piecePoint(door);
  const cell = (dz: number, kind: "floor" | "roof") => snapPiece(kind, at.x + 0.2, at.z + dz, 0);
  plot.pieces.push(door, cell(1, "floor"), cell(1, "roof"));
  assert.equal(indoorsOf(plot, door)?.side, 1);
  plot.pieces.push(cell(-1, "floor"), cell(-1, "roof"));
  assert.equal(indoorsOf(plot, door), null, "a door between two rooms");
});

test("on waking, the nearest chest and the nearest bench are the ones pointed out", () => {
  const plot = emptyHomestead();
  const near = snapPiece("chest", 52, 36, 0), far = snapPiece("chest", 60, 36, 0), bench = snapPiece("bench", 52, 40, 0);
  plot.pieces.push(far, near, bench);
  assert.deepEqual(morningPieces(plot, { x: 52, z: 37 }), [near, bench]);
});

test("the flame is still the last thing in the home bed, which is how day leaves it undrawn", () => {
  assert.match(readFileSync(new URL("./bedroll.ts", import.meta.url), "utf8"), /0xe6d9b8\),\s*flame\(\),\s*\]\);/);
});

test("a plaque stays wholly inside the clear part of the view, on any shape of screen, and two never overprint", () => {
  for (const view of [{ w: 844, h: 390 }, { w: 1280, h: 800 }, { w: 1024, h: 768 }, { w: 390, h: 844 }]) {
    const size = { w: 170, h: 27 }, wide = view.w >= view.h;
    for (const [x, y] of [[-500, 900], [5000, -90], [view.w / 2, view.h / 2], [view.w * 0.8, view.h * 0.6]]) {
      const s = cueSpot(x, y, size, view);
      assert.ok(s.x - size.w / 2 >= view.w * (wide ? 0.25 : 0.02) - 0.5 && s.x + size.w / 2 <= view.w * (wide ? 0.82 : 0.98) + 0.5, `${view.w}x${view.h} x ${s.x}`);
      assert.ok(s.y - size.h / 2 >= view.h * 0.27 - 0.5 && s.y + size.h / 2 <= view.h * 0.5 + 0.5, `${view.w}x${view.h} y ${s.y}`);
    }
    const taken: { x: number; y: number; w: number }[] = [];
    for (let n = 0; n < 3; n++) taken.push({ ...cueSpot(400 + n * 4, view.h * 0.4, size, view, taken), w: size.w });
    for (const [a, b] of [[0, 1], [0, 2], [1, 2]]) assert.ok(Math.abs(taken[a].y - taken[b].y) >= size.h, `${view.w}x${view.h} three stacked`);
  }
});

test("a solid wall parts two places, and a doorway or a wall off to one side does not", () => {
  const plot = emptyHomestead(), wall = snapPiece("wall", 52, 35, 0), at = piecePoint(wall);
  const a = { x: at.x, z: at.z - 1 }, b = { x: at.x + 0.3, z: at.z + 1 };
  plot.pieces.push(wall);
  assert.ok(walledOff(plot, a, b));
  assert.ok(!walledOff(plot, { x: a.x + 4, z: a.z }, { x: b.x + 4, z: b.z }));
  assert.ok(!walledOff(plot, a, { x: a.x + 0.5, z: a.z }), "the same side");
  plot.pieces = [snapPiece("doorway", 52, 35, 0)];
  assert.ok(!walledOff(plot, a, b));
});

test("indoors means floored and roofed", () => {
  const plot = emptyHomestead(), floor = snapPiece("floor", 52, 36, 0), at = piecePoint(floor);
  plot.pieces.push(floor);
  assert.ok(!indoorsAt(plot, at.x, at.z));
  plot.pieces.push(snapPiece("roof", at.x, at.z, 0));
  assert.ok(indoorsAt(plot, at.x + 0.5, at.z - 0.5));
  assert.ok(!indoorsAt(plot, at.x + 9, at.z));
});

test("the bed says what is left to do with it", () => {
  assert.match(bedWords(false, true, true), /make it home/);
  assert.match(bedWords(true, true, false), /needs a room/);
  assert.match(bedWords(true, true, true), /sleep till morning/);
  assert.match(bedWords(true, false, true), /at night/);
});

test("the words watched for are still the game's own", () => {
  const src = (file: string) => read(new URL(file, import.meta.url), "utf8");
  assert.ok(src("../Game.ts").includes(`"${SLEPT_WORDS}"`));
  const rules = src("../systems/home-interior.ts") + src("../systems/homestead.ts");
  for (const words of BED_PROMPTS) assert.ok(rules.includes(`"${words}"`), words);
});

test("the night darkens, lifts, and only then is the morning named, all within one toast's cooldown", () => {
  assert.ok(0 < NIGHT.dark && NIGHT.dark < NIGHT.card && NIGHT.card < NIGHT.over);
  assert.ok(NIGHT.over > 3.2, "longer than a toast can come back after a menu");
});
