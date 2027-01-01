// Which names and speech bubbles show, and that nobody is named through a house.
//   node --experimental-strip-types --test src/game/play/npc-plates.test.ts
import assert from "node:assert/strict";
import { test } from "node:test";
import { NpcPlates, dodge, pickLabels, underHud, walled, type Label } from "./npc-plates.ts";

const at = (id: string, x: number, say = ""): Label => ({ id, x, y: 1.8, z: 0, name: id, role: "", say });

test("the nearest few are named, a caller is heard from further off, and at most two speak", () => {
  const all = [at("far", 12), at("c", 5), at("a", 1), at("b", 3), at("d", 7)];
  assert.deepEqual(pickLabels(all, { x: 0, z: 0 }, 3).map((o) => o.l.id), ["a", "b", "c"]);
  assert.deepEqual(pickLabels([at("far", 12, "Hello"), at("quiet", 12)], { x: 0, z: 0 }, 3).map((o) => o.l.id), ["far"]);
  assert.deepEqual(pickLabels([at("a", 1, "x"), at("b", 2, "x"), at("c", 3, "x")], { x: 0, z: 0 }, 5).map((o) => o.l.say), ["x", "x", ""]);
});

test("a house hides a name, a post does not", () => {
  const house = (x: number) => x > 3 && x < 7, post = (x: number) => x > 3 && x < 3.6;
  assert.equal(walled(house, 0, 0, 10, 0), true);
  assert.equal(walled(post, 0, 0, 10, 0), false);
  assert.equal(walled(() => false, 0, 0, 10, 0), false);
});

test("no name is printed over the HUD corners, and the middle of the screen stays free for them", () => {
  for (const [w, h] of [[844, 390], [1280, 720], [390, 844]]) {
    assert.ok(underHud(40, 40, w, h) && underHud(w - 40, 40, w, h));
    assert.ok(!underHud(w / 2, h / 2, w, h) && !underHud(w / 2, h * 0.2, w, h));
  }
});

test("speech moves clear of a button or the hint card, and is dropped rather than read from across the screen", () => {
  const lock = { l: 600, t: 206, r: 644, b: 252 }, hint = { l: 300, t: 110, r: 536, b: 173 };
  assert.equal(dodge(613, 227, 74, 30, []), 227);
  assert.equal(dodge(613, 227, 74, 30, [lock]), 204);
  assert.equal(dodge(400, 150, 100, 40, [hint]), 108);
  assert.equal(dodge(400, 173, 100, 40, [{ ...hint, t: 40 }]), null);
  assert.equal(dodge(400, 20, 100, 40, []), null);
});

test("a frame asks for sizes before it writes, and writes only what has changed", () => {
  const log: string[] = [], g = globalThis as Record<string, unknown>;
  const make = () => ({
    textContent: "", append() {}, appendChild() {}, remove() {},
    get offsetWidth() { log.push("read"); return 60; }, get offsetHeight() { return 20; },
    style: new Proxy({}, { set: (_, k) => (log.push(String(k)), true) }),
  });
  Object.assign(g, { window: { innerWidth: 1280, innerHeight: 720 }, document: { createElement: make, querySelectorAll: () => [] } });
  try {
    const plates = new NpcPlates(make() as never), all = [at("a", 1), at("b", 2)];
    const frame = (dt = 1) => { log.length = 0; plates.update(dt, all, { x: 0, z: 0 }, { x: 0, z: 0 }, (x) => ({ x: 500 + x * 100, y: 300 }), () => false); return log.join(); };
    assert.equal(frame(), "read,read,opacity,transform,opacity,transform");
    assert.equal(frame(), "");
    all[1]!.x = 2.5;
    assert.equal(frame(), "transform");
  } finally {
    delete g.window;
    delete g.document;
  }
});
