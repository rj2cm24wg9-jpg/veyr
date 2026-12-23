import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { SEAM, wire } from "./seam.mjs";

test("the seam fits the Game.ts in this tree, once, and wiring twice changes nothing", () => {
  const game = readFileSync(new URL("../../src/game/Game.ts", import.meta.url), "utf8");
  const wired = wire(game);
  assert.equal(wire(wired), wired);
  for (const { add } of SEAM) assert.equal(wired.split(add).length, 2, add);
});

test("a Game.ts whose anchor has moved is refused, never half wired", () => {
  assert.throws(() => wire("nothing here"), /seam anchor stands 0 times/);
});
