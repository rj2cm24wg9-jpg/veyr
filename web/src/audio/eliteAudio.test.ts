import assert from "node:assert/strict";
import { createHash } from "node:crypto";
import { readFileSync } from "node:fs";
import test from "node:test";
import { BOSSES } from "../game/data/bosses.ts";
import { bossAudioId, bossTransition, ELITE_KINDS, ELITE_SFX, eliteCue, eliteTransition, isElite, type EliteSfxId } from "./eliteAudio.ts";
import { sfxFiles } from "./samples.ts";

test("elite stingers read actual combat states and never play defeat on an unobserved carcass", () => {
  for (const kind of ELITE_KINDS) assert.ok(isElite(kind));
  assert.ok(isElite("warlord"));
  assert.ok(!isElite("redcap"));
  assert.equal(eliteTransition(false, "chase"), "engage");
  assert.equal(eliteTransition(false, "tell"), "engage");
  for (const st of ["tell", "active", "recover", "chase", "return", "idle"]) {
    assert.equal(eliteTransition(true, st), undefined);
  }
  assert.equal(eliteTransition(false, "dead"), undefined);
  assert.equal(eliteTransition(true, "dead"), "defeat");
});

test("boss cues come from phase and state edges, not steady tells or a loaded corpse", () => {
  for (const id of Object.keys(BOSSES)) assert.equal(bossAudioId(id), id);
  assert.equal(bossAudioId("constructor"), undefined);
  const state = (st: string, phaseN = 1) => ({ st, phaseN });
  assert.deepEqual(bossTransition("cookie", state("waddle"), state("bow")), { boss: "cookie", type: "telegraph" });
  assert.deepEqual(bossTransition("finlay", state("stalk"), state("riptell")), { boss: "finlay", type: "telegraph" });
  assert.deepEqual(bossTransition("boe", state("idle"), state("idle", 2)), { boss: "boe", type: "phase", phase: 2 });
  assert.deepEqual(bossTransition("bram", state("idle"), state("enrage", 2)), { boss: "bram", type: "enrage" });
  assert.deepEqual(bossTransition("bram", state("enrage", 2), state("dying", 2)), { boss: "bram", type: "death" });
  assert.equal(bossTransition("bram", state("enrage", 2), state("enrage", 2)), undefined);
  assert.equal(bossTransition("cookie", state("dormant"), state("dead")), undefined);
  assert.equal(bossTransition("cookie", state("dying"), state("dead")), undefined);
});

test("each elite selects dedicated takes without changing Waylay and Tollbreaker cues", () => {
  for (const type of ["engage", "defeat"] as const) {
    for (const elite of ELITE_KINDS) assert.equal(eliteCue({ elite, type }), `elite_${elite}_${type}`);
    assert.equal(eliteCue({ elite: "waylay", type }), `elite_waylay_${type}`);
    assert.equal(eliteCue({ elite: "tollbreaker", type }), `elite_tollbreaker_${type}`);
  }
  assert.equal(eliteCue({ elite: "tollbreaker", type: "phase" }), "elite_tollbreaker_phase");
  assert.equal(eliteCue({ elite: "tollbreaker", type: "enrage" }), "elite_tollbreaker_enrage");
});

test("every elite cue has both locked delivery files and exact source provenance", () => {
  const root = new URL("../../../", import.meta.url);
  const file = (p: string) => readFileSync(new URL(p, root));
  const lock = JSON.parse(file("tools/audio02/elite-stingers.lock.json").toString());
  const credits = file("AUDIO_ASSET_CREDITS.md").toString().split("\n");
  const register = file("Docs/art/ASSET_REGISTER.csv").toString().split("\n");
  const notes = file("Docs/audio/ELITE_STINGER_NOTES.md").toString().split("\n");
  const stems = (Object.keys(ELITE_SFX) as EliteSfxId[]).flatMap(sfxFiles).map((stem) => stem.slice(1));
  const sourceHashes = new Set<string>();
  assert.deepEqual(Object.keys(lock).sort(), stems.sort());
  for (const stem of stems) {
    const row = lock[stem];
    assert.equal(row.licence, "CC0-1.0");
    assert.match(row.sourceSha256, /^[\da-f]{64}$/);
    const perElite = ELITE_KINDS.some((elite) => row.elite === elite);
    if (row.elite) {
      assert.equal(eliteCue({ elite: row.elite, type: row.cue }), stem.replace("audio/sfx/", "").slice(0, -2));
    }
    if (perElite) {
      assert.equal(row.driveStatus, "not verified (Drive 403)");
      assert.equal(row.driveId, undefined);
      assert.equal(row.drivePath, undefined);
      assert.match(row.publisherFile, /^https:\/\/opengameart\.org\/sites\/default\/files\//);
      assert.ok(notes.some((line) => line.includes(row.publisher) && line.includes(row.sourceSha256)));
      assert.ok(row.sourceBytes > 0 && row.start >= 0 && row.duration > 0);
      if (row.cue === "engage") {
        const defeat = lock[stem.replace("_engage_", "_defeat_")];
        assert.equal(defeat.sourceSha256, row.sourceSha256);
        assert.ok(row.start + row.duration <= defeat.start);
        assert.ok(!sourceHashes.has(row.sourceSha256));
        sourceHashes.add(row.sourceSha256);
      }
    } else {
      if (row.elite) {
        assert.match(row.driveCatalogueSha256Prefix, /^[\da-f]{16}$/);
        assert.ok(row.sourceSha256.startsWith(row.driveCatalogueSha256Prefix));
      }
      assert.match(row.driveId, /^[\w-]+$/);
      const prefix = "Veyrmarch Master Asset Library / ";
      assert.ok(row.drivePath.startsWith(prefix));
      assert.ok(notes.some((line) => line.includes(row.drivePath.slice(prefix.length)) && line.includes(row.driveId)));
    }
    assert.ok(credits.some((line) => line.includes(stem) && line.includes(row.author) && line.includes(row.publisher)));
    assert.ok(Math.abs(row.lufs.opus - row.lufs.m4a) <= 0.25);
    for (const ext of ["opus", "m4a"]) {
      const path = `${stem}.${ext}`;
      const data = file(`web/public/${path}`);
      assert.equal(data.length, row.bytes[ext]);
      assert.equal(createHash("sha256").update(data).digest("hex"), row.sha256[ext]);
      assert.ok(register.some((line) => line.startsWith(`${path},${row.publisher},${row.licence},${row.author},`)));
    }
  }
  assert.equal(sourceHashes.size, ELITE_KINDS.length);
  for (const row of Object.values(lock)) {
    const { elite, sourceSha256 } = row as { elite?: string; sourceSha256: string };
    if (!ELITE_KINDS.some((kind) => kind === elite)) assert.ok(!sourceHashes.has(sourceSha256));
  }
});
