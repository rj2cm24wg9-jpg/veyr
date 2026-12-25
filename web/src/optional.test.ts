import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { isOptional, optional } from "./optional.ts";

test("code the game can do without is known as such for as long as it is on its way, and its failure is its caller's", async () => {
  // Vite says that a chunk could not be fetched before whoever asked for it hears of it: main.tsx has to know by then
  let then = false;
  await assert.rejects(optional(() => Promise.reject(new TypeError("offline")).catch((e) => { then = isOptional(); throw e; })), /offline/);
  assert.deepEqual([then, isOptional()], [true, false]);
  assert.equal(await optional(async () => (isOptional() ? "here" : "")), "here");
  assert.equal(isOptional(), false);
});

test("the page is not loaded again for want of the voices", () => {
  const main = readFileSync(new URL("./main.tsx", import.meta.url), "utf8"), game = readFileSync(new URL("./game/Game.ts", import.meta.url), "utf8");
  assert.match(main, /addEventListener\("vite:preloadError", \(e\) => \{\s*if \(isOptional\(\)\) return;/);
  assert.match(game, /optional\(\(\) => import\("\.\.\/voice\/speech"\)\)/);
});
