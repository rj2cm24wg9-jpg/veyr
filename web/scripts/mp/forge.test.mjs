// MP-T0 security: `__veyr.forge()` exists only in test builds. Builds the production bundle and reads it.
//   node --test scripts/mp/forge.test.mjs
import assert from "node:assert/strict";
import { mkdtempSync, readdirSync, readFileSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { test } from "node:test";
import { build } from "vite";
import { WEB } from "./driver.mjs";

/** Every script the build emits, as one string. */
async function bundle(env) {
  const dir = mkdtempSync(join(tmpdir(), "veyr-forge-"));
  const saved = process.env.VITE_MP_TEST;
  if (env.VITE_MP_TEST === undefined) delete process.env.VITE_MP_TEST;
  else process.env.VITE_MP_TEST = env.VITE_MP_TEST;
  try {
    await build({ root: WEB, mode: "production", logLevel: "silent", build: { outDir: dir, emptyOutDir: true, reportCompressedSize: false } });
    return readdirSync(join(dir, "assets")).filter((f) => f.endsWith(".js")).map((f) => readFileSync(join(dir, "assets", f), "utf8")).join("\n");
  } finally {
    if (saved === undefined) delete process.env.VITE_MP_TEST;
    else process.env.VITE_MP_TEST = saved;
    rmSync(dir, { recursive: true, force: true });
  }
}

test("MP-T0 forge() is absent from the production bundle and present in the test build", async () => {
  const prod = await bundle({});
  // the hooks object is there (so the search below is looking at the right code) ...
  assert.match(prod, /renderMin/, "the production bundle carries the ordinary test hooks");
  // ... but not forge(): its body answers with strings found nowhere else, and the build flag is folded away with it
  // (the word "forge" alone proves nothing: the game has forges)
  assert.doesNotMatch(prod, /mp-forge/, "forge()'s body is in the production bundle");
  assert.doesNotMatch(prod, /VITE_MP_TEST/);
  const testBuild = await bundle({ VITE_MP_TEST: "1" });
  assert.match(testBuild, /forge:\w+=>\{[^}]*mp-forge: offline/, "the test build has forge() (otherwise the check above proves nothing)");
});
