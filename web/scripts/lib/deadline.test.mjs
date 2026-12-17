import { test } from "node:test";
import assert from "node:assert/strict";
import { withDeadline } from "./deadline.mjs";

test("S6 withDeadline passes a settled call through", async () => {
  assert.equal(await withDeadline(Promise.resolve(7), 1000, "load"), 7);
});

test("S6 withDeadline names a call that never settles, with the page state", async () => {
  await assert.rejects(withDeadline(new Promise(() => {}), 20, "zone load mire at lap1:4", async () => 'zoneLoads {"pending":{"mire":"build"}}'),
    /^Error: zone load mire at lap1:4 did not settle \(timed out after 0\.02s\); zoneLoads \{"pending":\{"mire":"build"\}\}$/);
});

test("S6 withDeadline turns Playwright's multi-line error into one line", async () => {
  const gc = Promise.reject(new Error("page.evaluate: Resulting promise was garbage collected\n    at stack"));
  await assert.rejects(withDeadline(gc, 1000, "zone load keep"), (e) => e.message === "zone load keep did not settle (page.evaluate: Resulting promise was garbage collected)");
});

test("S6 withDeadline still reports when the state itself cannot be read", async () => {
  await assert.rejects(withDeadline(new Promise(() => {}), 10, "zone load waste", async () => { throw new Error("Target page closed\nmore"); }),
    /did not settle \(timed out after 0\.01s\); state unreadable: Target page closed$/);
});
