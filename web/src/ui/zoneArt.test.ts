import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { zoneArt, zoneArtUrl } from "./zoneArt.ts";

const app = readFileSync(new URL("../App.tsx", import.meta.url), "utf8");

test("zones without their own panel art borrow a neighbour's", () => {
  // public/art has no zone-mine.webp or zone-burger.webp; the death screen
  // used the raw zone id and showed a broken background in those zones.
  assert.equal(zoneArt("mine"), "keep");
  assert.equal(zoneArt("burger"), "over");
  assert.equal(zoneArt("over"), "over");
  assert.equal(zoneArt("mire"), "mire");
});

test("zoneArtUrl builds the whole panel path", () => {
  assert.equal(zoneArtUrl("mine"), "/art/zone-keep.webp");
  assert.equal(zoneArtUrl("burger"), "/art/zone-over.webp");
  assert.equal(zoneArtUrl("mire"), "/art/zone-mire.webp");
});

test("every zone-art background in App goes through zoneArtUrl", () => {
  // The /art/zone-<id>.webp template was copy-pasted at four App
  // sites (region, pause, shrine heads, death); zoneArt.ts owns the
  // whole path so the folder/prefix/extension cannot drift per site.
  assert.ok(!app.includes("/art/zone-"), "zone art path template still copied in App");
  assert.ok(!app.includes('hud.zone === "mine"'), "inline mine/burger art mapping remains");
  assert.ok((app.match(/zoneArtUrl\(hud\.zone\)/g) ?? []).length >= 3, "region, pause and death art must all use zoneArtUrl");
  assert.ok(app.includes("zoneArtUrl(shrines[0].zone"), "shrine-head art must use zoneArtUrl");
});
