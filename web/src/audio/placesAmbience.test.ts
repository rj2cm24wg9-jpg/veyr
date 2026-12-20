import assert from "node:assert/strict";
import { readFileSync, statSync } from "node:fs";
import { test } from "node:test";
import { PLACE_AMBIENCE, PLACE_LOOPS, scenePlace } from "./placesAmbience.ts";
import { loopFile } from "./samples.ts";

test("place catalogue has both gain-matched encodings, exact sizes and CC0 Drive provenance", () => {
  const root = new URL("../../../", import.meta.url);
  const read = (name: string) => readFileSync(new URL(name, root), "utf8");
  const lock = JSON.parse(read("tools/audio02/places-ambience.lock.json"));
  const credits = read("AUDIO_ASSET_CREDITS.md");
  const register = read("Docs/art/ASSET_REGISTER.csv").split("\n");
  const stemFor = (id: (typeof PLACE_LOOPS)[number]) => loopFile(id).slice(1);
  assert.deepEqual(Object.keys(lock).sort(), PLACE_LOOPS.map(stemFor).sort());
  assert.deepEqual(new Set(Object.values(PLACE_AMBIENCE).flatMap(Object.keys)), new Set(PLACE_LOOPS));
  for (const layers of Object.values(PLACE_AMBIENCE)) {
    for (const gain of Object.values(layers)) assert.ok(gain > 0 && gain <= 1);
  }
  for (const id of PLACE_LOOPS) {
    const stem = stemFor(id);
    const row = lock[stem];
    assert.equal(row.licence, "CC0-1.0");
    assert.match(row.drivePath, /^Veyrmarch Master Asset Library \/ 13 — Sound Effects and Ambience \/ [^/]+ \/ [^/]+\.(mp3|wav)$/);
    assert.match(row.driveId, /^[\w-]{25,}$/);
    assert.match(row.sourceSha256, /^[0-9a-f]{64}$/);
    assert.ok(credits.split("\n").some((line) => [id, row.publisher, row.author, "CC0 1.0"].every((value) => line.includes(value))));
    assert.deepEqual(Object.keys(row.encodings).sort(), ["m4a", "opus"]);
    for (const ext of ["opus", "m4a"]) {
      const asset = `${stem}.${ext}`;
      const { bytes, rmsDbfs, seamStep, nearbyStepP95 } = row.encodings[ext];
      assert.equal(statSync(new URL(`web/public/${asset}`, root)).size, bytes);
      assert.ok(register.some((line) => line.startsWith(`${asset},${row.publisher},${row.licence},${row.author},`)));
      assert.ok(Math.abs(rmsDbfs - (-25.31)) < 2.5, `${asset} is outside the reference RMS window`);
      assert.ok(seamStep >= 0 && seamStep < nearbyStepP95, `${asset} has a seam spike`);
    }
  }
});

test("only matching world zones and regions select automatic ambience", () => {
  const scene = (zone: string, region: string, mode = "play") => scenePlace({ mode, zone, region });
  for (const [zone, regions] of [
    ["over", ["hearthfen"]],
    ["kingdom", ["harrenvale", "market", "millcross", "barley_arch", "wayfarers_rest"]],
    ["burger", ["bun_gate", "stall", "griddle"]],
  ] as const) {
    for (const region of regions) {
      assert.equal(scene(zone, region), region);
      for (const mode of ["title", "create", "select", "loading"]) assert.equal(scene(zone, region, mode), null);
      assert.equal(scene("castle", region), null);
    }
  }
  assert.equal(scene("kingdom", "market", "shop"), "market");
  assert.equal(scene("burger", "burger"), null);
  assert.equal(scene("kingdom", "forge"), null);
  assert.equal(scenePlace(null), null);
});
