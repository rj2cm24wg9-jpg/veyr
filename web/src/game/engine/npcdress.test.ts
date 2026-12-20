import { test } from "node:test";
import assert from "node:assert/strict";
import { GOB_HEIGHT, gaitPick, shade } from "./npcdress.ts";

test("npcdress loads under node and its re-exports behave", () => {
  assert.ok(GOB_HEIGHT > 0 && GOB_HEIGHT < 1, "goblin bodies are shorter than a person");
  assert.equal(shade(0x804020, 1), 0x804020, "shade by 1 is identity");
  assert.equal(shade(0xffffff, 2), 0xffffff, "shade clamps channels at 255");
  assert.equal(shade(0x804020, 0), 0, "shade by 0 is black");
  assert.ok(gaitPick(1, 1.4, 3.2).rate > 0, "gaitPick re-export is wired");
});
