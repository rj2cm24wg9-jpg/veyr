import assert from "node:assert/strict";
import { test } from "node:test";
import { onLeaving } from "./solo-save.ts";

test("the save is written when the page is hidden, left, frozen or loses focus, and not when it comes back", () => {
  const win = new EventTarget();
  const doc = Object.assign(new EventTarget(), { visibilityState: "visible" });
  let writes = 0;
  onLeaving(() => writes++, win, doc);
  doc.dispatchEvent(new Event("visibilitychange"));
  assert.equal(writes, 0);
  doc.visibilityState = "hidden";
  doc.dispatchEvent(new Event("visibilitychange"));
  win.dispatchEvent(new Event("blur"));
  win.dispatchEvent(new Event("pagehide"));
  doc.dispatchEvent(new Event("freeze"));
  assert.equal(writes, 4);
  win.dispatchEvent(new Event("focus"));
  assert.equal(writes, 4);
});
