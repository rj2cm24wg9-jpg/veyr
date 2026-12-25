import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import test from "node:test";
import { again } from "./again.ts";

test("a body refused twice comes on the third ask", async () => {
  let asked = 0;
  const got = await again(async () => { if (++asked < 3) throw new Error("403"); return "archer"; }, [1, 1, 1]);
  assert.equal(got, "archer");
  assert.equal(asked, 3);
});

test("when the waits run out the last refusal is passed on", async () => {
  let asked = 0;
  await assert.rejects(again(async () => { throw new Error(`refusal ${++asked}`); }, [1, 1]), /refusal 3/);
});

test("the bodies worn over a stand-in are asked for again, the traveller's among them", () => {
  const src = readFileSync(new URL("../play/gobkit.ts", import.meta.url), "utf8");
  assert.match(src, /const p = again\(\(\) => shared\(\)\.then\(\(l\) => l\.loadAsync\(url\)\)\)/);
});
