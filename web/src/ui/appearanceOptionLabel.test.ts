import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { appearanceOptionLabel } from "./appearanceOptionLabel.ts";

// Creator option buttons announced pressed state, and swatches said
// "skin 1", but a hover never named the group, the option and whether
// it was the current choice.

test("an appearance option names its group, its option and its selected state", () => {
  assert.equal(appearanceOptionLabel("Build", "Slight", true), "Build: Slight, selected");
  assert.equal(appearanceOptionLabel("Build", "Average", false), "Build: Average, not selected");
  assert.equal(appearanceOptionLabel("Build", "Broad", false), "Build: Broad, not selected");
  assert.equal(appearanceOptionLabel("Hair style", "Tied", true), "Hair style: Tied, selected");
  assert.equal(appearanceOptionLabel("Hair style", "Shaved", false), "Hair style: Shaved, not selected");
  assert.equal(appearanceOptionLabel("Beard", "Clean-shaven", true), "Beard: Clean-shaven, selected");
  assert.equal(appearanceOptionLabel("Beard", "Bearded", false), "Beard: Bearded, not selected");
  assert.equal(appearanceOptionLabel("Skin", "1", true), "Skin: 1, selected");
  assert.equal(appearanceOptionLabel("Skin", "5", false), "Skin: 5, not selected");
  assert.equal(appearanceOptionLabel("Hair colour", "2", false), "Hair colour: 2, not selected");
  assert.equal(appearanceOptionLabel("Coat", "3", true), "Coat: 3, selected");
});

test("selected and not selected stay distinct for the same option", () => {
  const on = appearanceOptionLabel("Hair style", "Long", true);
  const off = appearanceOptionLabel("Hair style", "Long", false);
  assert.notEqual(on, off);
  assert.match(on, /selected$/);
  assert.match(off, /not selected$/);
  assert.equal(on.includes("not selected"), false);
});

test("creator option buttons title from the helper and keep pressed state", () => {
  const app = readFileSync(new URL("../App.tsx", import.meta.url), "utf8");
  assert.ok(app.includes('import { appearanceOptionLabel } from "./ui/appearanceOptionLabel";'), "creator does not use the option label helper");
  for (const call of [
    'appearanceOptionLabel("Build", b, look.body === i)',
    'appearanceOptionLabel("Hair style", s, look.hair === i)',
    'appearanceOptionLabel("Beard", "Clean-shaven", look.beard === 0)',
    'appearanceOptionLabel("Beard", "Bearded", look.beard === 1)',
    'appearanceOptionLabel("Skin", String(i + 1), look.skin === i)',
    'appearanceOptionLabel("Hair colour", String(i + 1), look.hairColor === i)',
    'appearanceOptionLabel("Coat", String(i + 1), look.coat === i)',
  ]) {
    assert.ok(app.includes(`title={${call}}`), `missing hover title ${call}`);
    assert.ok(app.includes(`aria-label={${call}}`), `missing accessible name ${call}`);
  }
  assert.ok(app.includes("aria-pressed={look.body === i}"), "build no longer announces pressed");
  assert.ok(app.includes("aria-pressed={look.hair === i}"), "hair style no longer announces pressed");
  assert.ok(app.includes("aria-pressed={look.beard === 0}"), "clean-shaven no longer announces pressed");
  assert.ok(app.includes("aria-pressed={look.beard === 1}"), "bearded no longer announces pressed");
  assert.ok(app.includes("aria-pressed={look.skin === i}"), "skin no longer announces pressed");
  assert.ok(app.includes("aria-pressed={look.hairColor === i}"), "hair colour no longer announces pressed");
  assert.ok(app.includes("aria-pressed={look.coat === i}"), "coat no longer announces pressed");
});
