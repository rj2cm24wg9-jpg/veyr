// Which names and speech bubbles show, and that nobody is named through a house.
//   node --experimental-strip-types --test src/game/play/npc-plates.test.ts
import assert from "node:assert/strict";
import { test } from "node:test";
import { dodge, pickLabels, underHud, walled, type Label } from "./npc-plates.ts";

const at = (id: string, x: number, say = ""): Label => ({ id, x, y: 1.8, z: 0, name: id, role: "", say });

test("the nearest few are named, a caller is heard from further off, and at most two speak", () => {
  const all = [at("far", 12), at("c", 5), at("a", 1), at("b", 3), at("d", 7)];
  assert.deepEqual(pickLabels(all, { x: 0, z: 0 }, 3).map((o) => o.l.id), ["a", "b", "c"]);
  assert.deepEqual(pickLabels([at("far", 12, "Hello"), at("quiet", 12)], { x: 0, z: 0 }, 3).map((o) => o.l.id), ["far"]);
  assert.deepEqual(pickLabels([at("a", 1, "x"), at("b", 2, "x"), at("c", 3, "x")], { x: 0, z: 0 }, 5).map((o) => o.l.say), ["x", "x", ""]);
});

test("a conversation is heard out: its speaker keeps their words, however near and many the greetings", () => {
  const mara = { ...at("mara", 8, "That's the worst sword I've ever seen."), first: true }, near = [at("a", 1), at("b", 2, "x"), at("c", 3, "x"), at("d", 4)];
  assert.deepEqual(pickLabels([...near, mara], { x: 0, z: 0 }, 3).map((o) => [o.l.id, o.l.say]), [["mara", mara.say], ["a", ""], ["b", "x"]]);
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
