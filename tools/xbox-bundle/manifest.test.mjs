// node --test tools/xbox-bundle/manifest.test.mjs
import assert from "node:assert/strict";
import { test } from "node:test";
import { made, pack } from "./fixture.mjs";
import { readPack, record, report, trace } from "./manifest.mjs";

test("reads names, sizes and damage", () => {
  const good = readPack(pack({ "a.json": "hello", "b.json": "xy" }));
  assert.equal(good.engine, "4.8.0");
  assert.deepEqual([...good.files].map(([n, f]) => [n, f.size, f.whole]), [["a.json", 5, true], ["b.json", 2, true]]);
  assert.equal(readPack(pack({ "a.json": "hello", "b.json": "xy" }, "b.json")).files.get("b.json").whole, false);
  assert.throws(() => readPack(Buffer.from("PK\x03\x04")), /not a Godot pack/);
});

test("an imported file is traced by its whole path, not its name", () => {
  const files = readPack(pack({ [made("art/x/coat.webp", "bptc.ctex")]: "12345", "art/x/coat.webp.import": "1" })).files;
  const { rows, untraced } = trace(files, ["art/x/coat.webp", "art/y/coat.webp"]);
  assert.deepEqual(rows.map((r) => [r.source, r.packed, r.there]), [["art/x/coat.webp", 6, true], ["art/y/coat.webp", 0, false]]);
  assert.deepEqual(untraced, []);
});

test("a licence is found in the model's record or the page, and a missing one is named", () => {
  assert.equal(record("art/x/wolf_coat.webp", ["art/x/wolf.glb"], ""), "data/models.json");
  assert.equal(record("audio/sfx/a.ogg", [], "| Steps | `sfx/step` |"), "ASSETS.md");
  assert.equal(record("art/z/a.webp", ["art/x/wolf.glb"], "`art/x/`"), "");
  assert.equal(record("icon.svg", [], "| App icon | `icon.svg` |"), "ASSETS.md");
  const p = readPack(pack({ "art/z/a.res": "123" }));
  const text = report({ pack: p, sources: ["art/z/a.res", "audio/amb/rain.ogg", "audio/amb/lost.ogg"], models: [], page: "", presets: 'exclude_filter="audio/amb/rain.ogg"', name: "t" });
  assert.match(text, /no maker or licence written: `art\/z\/a\.res`/);
  assert.match(text, /left out: 2, of which 1 are held .* The rest: `audio\/amb\/lost\.ogg`/);
});
