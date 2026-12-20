import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";

// Technique buttons showed "In focus" only as inner text/class with
// no pressed state, and talent buttons never said clicking spends a
// point to learn the next rank. App.tsx is JSX, pin labels in source.
test("technique and talent buttons announce focus state and learn action", () => {
  const src = readFileSync(new URL("../App.tsx", import.meta.url), "utf8");
  assert.ok(src.includes("aria-pressed={t.focused}"), "technique focus state not announced");
  assert.ok(src.includes("aria-label={`${t.focused ? \"Take\" : \"Put\"} ${t.name} ${t.focused ? \"out of\" : \"in\"} focus`}"), "technique label does not name action");
  assert.ok(src.includes("aria-label={`Learn ${d.name}, rank ${d.rank} of ${d.max}`}"), "talent label does not name learn action and rank");
});

// The talents tab hard-coded "up to 25" while data/talents.ts owns
// TALENT_LEVEL_CAP; retuning the cap would leave the tab lying.
test("talents tab derives the level cap from TALENT_LEVEL_CAP", () => {
  const src = readFileSync(new URL("../App.tsx", import.meta.url), "utf8");
  assert.ok(!src.includes("each level up to 25"), "talents tab still hard-codes the level cap");
  assert.ok(src.includes("each level up to {TALENT_LEVEL_CAP}"), "talents tab does not derive the level cap");
});
