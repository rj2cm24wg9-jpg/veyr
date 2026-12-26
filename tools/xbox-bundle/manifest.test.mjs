// node --test tools/xbox-bundle/manifest.test.mjs
import assert from "node:assert/strict";
import { createHash } from "node:crypto";
import { test } from "node:test";
import { readPack, record, report, trace } from "./manifest.mjs";

const md5 = (d) => createHash("md5").update(d).digest();
/** A pack as Godot 4.8 writes it: head, the files, then the list of them. */
function pack(files, spoil) {
  const head = Buffer.alloc(112), base = head.length;
  head.write("GDPC"); [4, 4, 8, 0, 2].forEach((v, i) => head.writeUInt32LE(v, 4 + i * 4));
  const bodies = [], list = [Buffer.alloc(4)];
  let off = 0;
  list[0].writeUInt32LE(Object.keys(files).length);
  for (const [name, text] of Object.entries(files)) {
    const body = Buffer.from(text), path = Buffer.from(name.padEnd(Math.ceil(name.length / 4) * 4, "\0")), row = Buffer.alloc(4 + path.length + 36);
    row.writeUInt32LE(path.length); path.copy(row, 4);
    row.writeBigUInt64LE(BigInt(off), 4 + path.length); row.writeBigUInt64LE(BigInt(body.length), 12 + path.length); md5(body).copy(row, 20 + path.length);
    if (name === spoil) body[0] ^= 1;
    bodies.push(body); list.push(row); off += body.length;
  }
  head.writeBigUInt64LE(BigInt(base), 24); head.writeBigUInt64LE(BigInt(base + off), 32);
  return Buffer.concat([head, ...bodies, ...list]);
}
const made = (source, ext) => `.godot/imported/${source.split("/").pop()}-${md5("res://" + source).toString("hex")}.${ext}`;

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
