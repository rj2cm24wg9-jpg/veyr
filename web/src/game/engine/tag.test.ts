import { test } from "node:test";
import assert from "node:assert/strict";
import { attribute, own, tag, tagOf } from "./tag.ts";

interface N {
  userData: Record<string, unknown>;
  parent: N | null;
}
const node = (parent: N | null = null): N => ({ userData: {}, parent });

test("tag: sets the two fields and returns the object", () => {
  const o = node();
  assert.equal(tag(o, "prop", "mire"), o);
  assert.deepEqual(o.userData, { cat: "prop", owner: "mire" });
});

test("tag: an omitted owner is left alone", () => {
  const o = own(node(), "keep");
  tag(o, "building");
  assert.deepEqual(o.userData, { owner: "keep", cat: "building" });
});

test("tagOf: untagged is null and null", () => {
  assert.deepEqual(tagOf(node(node())), { cat: null, owner: null });
});

test("tagOf: inherits each field from the nearest object that has it", () => {
  const zone = own(node(), "waste");
  const batch = tag(node(zone), "building");
  const mesh = node(batch);
  assert.deepEqual(tagOf(mesh), { cat: "building", owner: "waste" });
  tag(mesh, "fx", "shared");
  assert.deepEqual(tagOf(mesh), { cat: "fx", owner: "shared" });
  assert.deepEqual(tagOf(batch), { cat: "building", owner: "waste" });
});

test("tagOf: an unknown category does not count", () => {
  const o = node();
  o.userData.cat = "scenery";
  o.userData.owner = "over";
  assert.deepEqual(tagOf(o), { cat: null, owner: "over" });
});

test("attribute: sums by key and reports the tagged share", () => {
  const rows = [
    { pass: "main", cat: "terrain", owner: "over", calls: 2, tris: 600 },
    { pass: "shadow", cat: "terrain", owner: "over", calls: 1, tris: 300 },
    { pass: "main", cat: "prop", owner: null, calls: 1, tris: 100 },
    { pass: "main", cat: null, owner: "over", calls: 0, tris: 0 },
  ];
  const a = attribute(rows, (r) => r.cat ?? "untagged");
  assert.deepEqual(a.by, { terrain: { calls: 3, tris: 900 }, prop: { calls: 1, tris: 100 }, untagged: { calls: 0, tris: 0 } });
  assert.equal(a.calls, 4);
  assert.equal(a.tris, 1000);
  assert.equal(a.attributedCalls, 0.75);
  assert.equal(a.attributedTris, 0.9);
  assert.equal(attribute([], (r) => r.pass).attributedCalls, 1);
});
