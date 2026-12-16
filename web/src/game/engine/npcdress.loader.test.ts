import assert from "node:assert/strict";
import test from "node:test";
import { readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";

const NPCDRESS_TS = readFileSync(fileURLToPath(new URL("./npcdress.ts", import.meta.url)), "utf8");

test("bodies2 registers MeshoptDecoder before loading compressed body files", () => {
  // bodies2 needs a WebGL renderer to initialize KTX2Loader, so this wiring check reads source.
  const start = NPCDRESS_TS.indexOf("function bodies2()");
  const end = NPCDRESS_TS.indexOf("\nconst tpl2", start);
  assert.ok(start >= 0 && end > start, "could not find the bodies2 loader block");
  const bodies2 = NPCDRESS_TS.slice(start, end);

  assert.ok(NPCDRESS_TS.includes('import { MeshoptDecoder } from "three/examples/jsm/libs/meshopt_decoder.module.js"'));
  assert.ok(bodies2.includes(".setMeshoptDecoder(MeshoptDecoder)"));
  assert.ok(bodies2.includes(".setKTX2Loader("));
});
