import assert from "node:assert/strict";
import { readFileSync, statSync } from "node:fs";
import { test } from "node:test";
import { COMBAT_SFX } from "./combat.ts";
import { sfxFiles, type SfxId } from "./samples.ts";

test("every combat cue has two exact-size encodings, Drive provenance and CC0 credits", () => {
  const root = new URL("../../../", import.meta.url);
  const read = (path: string) => readFileSync(new URL(path, root), "utf8");
  const credits = read("AUDIO_ASSET_CREDITS.md").split("\n");
  const catalogue = read("Docs/art/ASSET_REGISTER.csv").split("\n");
  const notes = read("Docs/audio/COMBAT_AUDIO_NOTES.md").split("\n");
  const lock = JSON.parse(read("tools/audio02/combat.lock.json"));
  const stems = (Object.keys(COMBAT_SFX) as SfxId[]).flatMap(sfxFiles).map((s) => s.slice(1));
  assert.deepEqual(Object.keys(lock).sort(), stems.sort());
  for (const stem of stems) {
    const entry = lock[stem];
    assert.equal(entry.licence, "CC0-1.0");
    assert.match(entry.driveId, /^[\w-]+$/);
    assert.match(entry.sourceSha256, /^[\da-f]{64}$/);
    const prefix = "Veyrmarch Master Asset Library / 13 - Sound Effects and Ambience / ";
    assert.ok(entry.drivePath.startsWith(prefix), stem);
    assert.ok(notes.some((line) => line.includes(entry.drivePath.slice(prefix.length)) && line.includes(entry.driveId)), stem);
    assert.ok(credits.some((line) => line.includes(`\`${stem}\``) && line.includes(`[CC0 1.0](${entry.publisher})`) && line.includes(entry.author)), stem);
    for (const ext of ["opus", "m4a"]) {
      assert.equal(statSync(new URL(`web/public/${stem}.${ext}`, root)).size, entry.bytes[ext]);
      assert.ok(catalogue.some((line) => line.startsWith(`${stem}.${ext},${entry.publisher},${entry.licence},${entry.author},`)));
    }
  }
});
