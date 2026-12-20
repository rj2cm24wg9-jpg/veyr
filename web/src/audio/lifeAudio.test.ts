import assert from "node:assert/strict";
import { readFileSync, statSync } from "node:fs";
import { test } from "node:test";
import { LIFE_SFX } from "./lifeAudio.ts";
import { sfxFiles, type SfxId } from "./samples.ts";

test("every life effect has both encodings, exact sizes and matching CC0 Drive provenance", () => {
  const root = new URL("../../../", import.meta.url);
  const read = (path: string) => readFileSync(new URL(path, root), "utf8");
  const credits = read("AUDIO_ASSET_CREDITS.md").split("\n");
  const register = read("Docs/art/ASSET_REGISTER.csv").split("\n");
  const notes = read("Docs/audio/UI_GATHER_CRAFT_AUDIO_NOTES.md").split("\n");
  const lock = JSON.parse(read("tools/audio02/ui-gather-craft.lock.json"));
  const stems = (Object.keys(LIFE_SFX) as SfxId[]).flatMap(sfxFiles).map((file) => file.slice(1));
  assert.deepEqual(Object.keys(lock).sort(), stems.sort());
  for (const stem of stems) {
    const record = lock[stem];
    assert.equal(record.licence, "CC0-1.0");
    assert.match(record.driveId, /^[\w-]+$/);
    assert.match(record.sourceSha256, /^[\da-f]{64}$/);
    const prefix = "Veyrmarch Master Asset Library / 13 — Sound Effects and Ambience / ";
    assert.ok(record.drivePath.startsWith(prefix));
    assert.ok(notes.some((line) => line.includes(record.drivePath.slice(prefix.length)) && line.includes(record.driveId)), stem);
    assert.ok(credits.some((line) => line.includes(`\`${stem}\``) && line.includes(record.author) && line.includes(`[CC0 1.0](${record.publisher})`)), stem);
    for (const ext of ["opus", "m4a"]) {
      assert.equal(statSync(new URL(`web/public/${stem}.${ext}`, root)).size, record.bytes[ext]);
      assert.ok(register.some((line) => line.startsWith(`${stem}.${ext},${record.publisher},${record.licence},${record.author},`)), stem);
    }
  }
});
