import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { chipFor, chipLayout, chipSpot, isTap, shapeOf, VERDICT_HEX, type Aim, type Rect } from "./placeConfirm.ts";

const aim = (a: Partial<Aim> = {}): Aim => ({ valid: true, busy: false, removing: false, piece: "Wall", status: "", ...a });
const read = (path: string) => readFileSync(new URL(path, import.meta.url), "utf8");

test("a wall or doorway that fits is green, named, and can be placed", () => {
  for (const piece of ["Wall", "Doorway"]) assert.deepEqual(chipFor(aim({ piece })), { verdict: "ok", action: "Place", ready: true, line: `${piece} fits here` });
});

test("a refused spot is red, says the game's own reason, and cannot be confirmed", () => {
  for (const status of ["That snap point is occupied.", "Not enough materials.", "Move closer to that snap point.", "Ground is too uneven here."])
    assert.deepEqual(chipFor(aim({ valid: false, status })), { verdict: "blocked", action: "Place", ready: false, line: status });
  assert.ok(chipFor(aim({ valid: false })).line, "never red without a word");
});

test("a second tap while the first is being saved does nothing", () => {
  assert.equal(chipFor(aim({ busy: true })).ready, false);
});

test("salvage is amber and says so", () => {
  const c = chipFor(aim({ removing: true }));
  assert.equal(c.verdict, "salvage");
  assert.equal(c.action, "Salvage");
});

test("the chip's colours are the ghost's colours", () => {
  const view = read("../game/world/homestead-view.ts");
  for (const hex of Object.values(VERDICT_HEX)) assert.ok(view.includes("0x" + hex.slice(1)), `${hex} is not a ghost colour`);
});

test("a tap is judged as the touch layer judges it", () => {
  assert.ok(isTap({ stick: false, straight: 0, travelled: 5.9 }));
  assert.ok(!isTap({ stick: false, straight: 0, travelled: 6 }), "a look that came back to where it began is not a tap");
  assert.ok(isTap({ stick: true, straight: 2, travelled: 40 }));
  assert.ok(!isTap({ stick: true, straight: 9, travelled: 9 }));
  const controls = read("./Controls.tsx");
  assert.match(controls, /l\.moved < 6 && e\.type/);
  assert.match(controls, /Math\.hypot\(e\.clientX - s\.ox, e\.clientY - s\.oy\) < 6/);
  assert.match(controls, /e\.clientX < w \* 0\.46/);
});

test("the chip stays on screen and off the panel wherever the ground is tapped, on phones both ways up", () => {
  const size = { w: 220, h: 84 };
  const cases: [string, { w: number; h: number }, Rect][] = [
    ["portrait", { w: 390, h: 844 }, { left: 8, top: 520, right: 378, bottom: 837 }],
    ["landscape", { w: 844, h: 390 }, { left: 8, top: 90, right: 378, bottom: 383 }],
  ];
  for (const [name, screen, panel] of cases) for (let x = 4; x < screen.w; x += 20) for (let y = 4; y < screen.h; y += 20) {
    if (x > panel.left - 1 && x < panel.right + 1 && y > panel.top - 1 && y < panel.bottom + 1) continue; // that tap is the panel's
    const s = chipSpot({ x, y }, size, screen, { avoid: [panel] });
    assert.ok(s.x >= 8 && s.y >= 8 && s.x + size.w <= screen.w - 8 && s.y + size.h <= screen.h - 8, `${name} ${x},${y} is off screen`);
    const clear = s.x >= panel.right || s.x + size.w <= panel.left || s.y >= panel.bottom || s.y + size.h <= panel.top;
    assert.ok(clear, `${name} ${x},${y} covers the panel`);
    assert.ok(x <= s.x || x >= s.x + size.w || y <= s.y || y >= s.y + size.h, `${name} ${x},${y} covers the tapped ground`);
  }
});

test("with room below, the chip hangs under the tap so the wall standing there stays in view", () => {
  const s = chipSpot({ x: 200, y: 300 }, { w: 220, h: 84 }, { w: 390, h: 844 }, { avoid: [] });
  assert.ok(s.y > 300);
});

test("on an upright phone the wall being confirmed is not hidden behind its own buttons", () => {
  // the case seen in the game: the tap lands just above the panel, with no room under it or to either side
  const tap = { x: 200, y: 427 }, size = { w: 220, h: 84 };
  const s = chipSpot(tap, size, { w: 390, h: 844 }, { avoid: [{ left: 8, top: 488, right: 378, bottom: 837 }] });
  assert.ok(s.y + size.h <= tap.y - 130, `the chip at y ${s.y} is over the wall`);
});

const phone = { w: 390, h: 844 };
const sizes = { wide: { w: 222, h: 84 }, tall: { w: 124, h: 150 } };
const panel: Rect = { left: 8, top: 488, right: 378, bottom: 837 };
const quest: Rect[] = [{ left: 50, top: 220, right: 215, bottom: 238 }, { left: 69, top: 238, right: 215, bottom: 252 }];
const hits = (s: { x: number; y: number }, size: { w: number; h: number }, r: Rect) => s.x < r.right && s.x + size.w > r.left && s.y < r.bottom && s.y + size.h > r.top;

test("upright, a wall's chip stacks beside it and covers neither the wall, the quest title nor the panel", () => {
  const tap = { x: 200, y: 411 };
  const s = chipLayout(tap, sizes, phone, { avoid: [panel], quest });
  assert.equal(s.form, "tall");
  for (const r of [...quest, panel, { left: 153, top: 288, right: 245, bottom: 408 }]) assert.ok(!hits(s, sizes.tall, r), `covers ${JSON.stringify(r)}`);
});

test("a floor lies flat, so its chip stays wide and close instead of climbing over a wall that is not there", () => {
  const tap = { x: 200, y: 411 };
  const s = chipLayout(tap, sizes, phone, { avoid: [panel], quest, shape: shapeOf(aim({ piece: "Floor" })) });
  assert.equal(s.form, "wide");
  assert.equal(s.cost, 0);
  assert.ok(tap.y - (s.y + sizes.wide.h) < 60, "it is close to the floor");
  assert.notDeepEqual(shapeOf(aim({ piece: "Floor", removing: true })), shapeOf(aim({ piece: "Floor" })), "salvage may be aimed at a wall");
});

test("wherever an upright phone is tapped, the quest title is never covered", () => {
  for (const piece of ["Wall", "Floor"]) for (let x = 5; x < phone.w; x += 15) for (let y = 260; y < panel.top; y += 15) {
    const s = chipLayout({ x, y }, sizes, phone, { avoid: [panel], quest, shape: shapeOf(aim({ piece })) });
    for (const r of [...quest, panel]) assert.ok(!hits(s, sizes[s.form], r), `${piece} at ${x},${y} covers ${JSON.stringify(r)}`);
  }
});

test("a low chest gets the wide chip close above it, not one sized for a wall", () => {
  const tap = { x: 200, y: 411 };
  const s = chipLayout(tap, sizes, phone, { avoid: [panel], quest, shape: shapeOf(aim({ piece: "Chest" })) });
  assert.equal(s.form, "wide");
  for (const r of [...quest, panel, { left: 172, top: 370, right: 228, bottom: 417 }]) assert.ok(!hits(s, sizes.wide, r), `covers ${JSON.stringify(r)}`);
});

test("a piece that snapped to the middle of its cell is not covered when the tap was near the cell's edge", () => {
  // outlines round the cell's middle (199,411), measured in the game
  const at = (half: number, up: number, down: number): Rect => ({ left: 199 - half, right: 199 + half, top: 411 - up, bottom: 411 + down });
  for (const [piece, r] of Object.entries({ Wall: at(46, 123, -20), Doorway: at(46, 123, -20), Palisade: at(46, 158, -15), Chest: at(28, 41, 6), Floor: at(47, 23, 23) }))
    for (let x = 155; x <= 243; x += 4) {
      const s = chipLayout({ x, y: 411 }, sizes, phone, { avoid: [panel], quest, shape: shapeOf(aim({ piece })) });
      for (const q of [r, ...quest, panel]) assert.ok(!hits(s, sizes[s.form], q), `${piece} tapped at ${x}: covers ${JSON.stringify(q)}`);
    }
});
