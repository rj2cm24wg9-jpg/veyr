import assert from "node:assert/strict";
import { readFileSync, statSync } from "node:fs";
import { test } from "node:test";
import { BOSS_AUDIO_PROFILES, BOSS_SFX } from "./bossAudio.ts";
import { sfxFiles, type SfxId } from "./samples.ts";

test("boss audio profiles escalate in the approved order, with Stevie strongest", () => {
  assert.deepEqual(Object.keys(BOSS_AUDIO_PROFILES), ["cookie", "bram", "boe", "finlay", "grave_king", "stevie"]);
  const profiles = Object.values(BOSS_AUDIO_PROFILES);
  for (let i = 0; i < profiles.length; i++) {
    const { gain, rate } = profiles[i];
    assert.ok(gain > 0 && gain <= 1 && rate > 0);
    if (i) {
      assert.ok(gain > profiles[i - 1].gain);
      assert.ok(rate < profiles[i - 1].rate);
    }
  }
});

test("each boss cue has both encodings, exact sizes and matching CC0 Drive provenance", () => {
  const root = new URL("../../../", import.meta.url);
  const read = (path: string) => readFileSync(new URL(path, root), "utf8");
  const credits = read("AUDIO_ASSET_CREDITS.md").split("\n");
  const register = read("Docs/art/ASSET_REGISTER.csv").split("\n");
  const notes = read("Docs/audio/BOSS_AUDIO_NOTES.md").split("\n");
  const lock = JSON.parse(read("tools/audio02/boss.lock.json"));
  const stems = (Object.keys(BOSS_SFX) as SfxId[]).flatMap(sfxFiles).map((file) => file.slice(1));
  assert.deepEqual(Object.keys(lock).sort(), stems.sort());
  for (const stem of stems) {
    const record = lock[stem];
    assert.equal(stem, `audio/sfx/boss_${record.cue}_1`);
    assert.equal(record.licence, "CC0-1.0");
    assert.match(record.driveId, /^[\w-]+$/);
    assert.match(record.sourceSha256, /^[\da-f]{64}$/);
    const prefix = "Veyrmarch Master Asset Library / ";
    assert.ok(record.drivePath.startsWith(prefix));
    assert.ok(notes.some((line) => line.includes(record.drivePath.slice(prefix.length)) && line.includes(record.driveId)), stem);
    assert.ok(credits.some((line) => line.includes(`\`${stem}\``) && line.includes(record.author) && line.includes(`[CC0 1.0](${record.publisher})`)), stem);
    for (const ext of ["opus", "m4a"]) {
      assert.equal(statSync(new URL(`web/public/${stem}.${ext}`, root)).size, record.bytes[ext]);
      assert.ok(register.some((line) => line.startsWith(`${stem}.${ext},${record.publisher},${record.licence},${record.author},`)), stem);
    }
  }
});
