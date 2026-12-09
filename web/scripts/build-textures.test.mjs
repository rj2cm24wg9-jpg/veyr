// GX-B02: the KTX2 manifest, the files it names and the models it is keyed by agree, and the transcoder is taken from the build.
import assert from "node:assert/strict";
import { existsSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { test } from "node:test";
import { fileURLToPath } from "node:url";
import { imageSize, readGlb } from "./check-assets.mjs";

const web = fileURLToPath(new URL("..", import.meta.url));
const { KTX2_MANIFEST } = await import("../src/game/engine/ktx2-manifest.ts");
const EDGE = { "512": 512, "1k": 1024, "2k": 2048 };

test("every manifest entry names a KTX2 file of the stated size for a texture the model has", () => {
  assert.ok(Object.keys(KTX2_MANIFEST).length > 0);
  for (const [model, textures] of Object.entries(KTX2_MANIFEST)) {
    const glb = readGlb(readFileSync(join(web, "public", model)));
    for (const [index, sizes] of Object.entries(textures)) {
      assert.ok(Number(index) < glb.images.length, `${model} has texture ${index}`);
      assert.ok(sizes["1k"], `${model} texture ${index} has a 1k file`);
      for (const [label, file] of Object.entries(sizes)) {
        const b = readFileSync(join(web, "public", file));
        assert.equal(b.subarray(1, 7).toString("latin1"), "KTX 20", `${file} is KTX2`);
        assert.deepEqual(imageSize(b), [EDGE[label], EDGE[label]], `${file} is ${label}`);
        assert.ok(b.readUInt32LE(40) > 1, `${file} carries its mip chain`);
      }
    }
  }
});

test("the transcoder is served from the build, not another host", () => {
  const src = readFileSync(join(web, "src/game/engine/ktx2.ts"), "utf8") + readFileSync(join(web, "vite.config.ts"), "utf8");
  assert.doesNotMatch(src, /https?:\/\//);
  for (const f of ["basis_transcoder.js", "basis_transcoder.wasm"]) assert.ok(existsSync(join(web, "node_modules/three/examples/jsm/libs/basis", f)), f);
});

test("the ktx2 flag is read from veyrmarch.ff.ktx2 and is off unless set", async () => {
  const { ff } = await import("../src/ui/flags.ts");
  globalThis.localStorage = { getItem: () => null };
  assert.equal(ff("ktx2"), false);
  globalThis.localStorage = { getItem: (k) => (k === "veyrmarch.ff.ktx2" ? "1" : null) };
  assert.equal(ff("ktx2"), true);
  delete globalThis.localStorage;
});
