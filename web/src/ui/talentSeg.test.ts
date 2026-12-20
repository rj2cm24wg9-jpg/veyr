import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";

// Technique buttons showed "In focus" only as inner text/class with
// no pressed state, and talent buttons never said clicking spends a
// point to learn the next rank. App.tsx is JSX, pin labels in source.
test("technique and talent buttons announce focus state and learn action", () => {
  const src = readFileSync(new URL("../App.tsx", import.meta.url), "utf8");
  assert.ok(src.includes("aria-pressed={t.focused}"), "technique focus state not announced");
  assert.ok(src.includes(": `${t.focused ? \"Take\" : \"Put\"} ${t.name} ${t.focused ? \"out of\" : \"in\"} focus`}"), "technique label does not name action");
  assert.ok(src.includes(': `${verb} ${rank}`}'), "talent label does not name learn action and rank");
});

// The talents tab hard-coded "up to 25" while data/talents.ts owns
// TALENT_LEVEL_CAP; retuning the cap would leave the tab lying.
test("talents tab derives the level cap from TALENT_LEVEL_CAP", () => {
  const src = readFileSync(new URL("../App.tsx", import.meta.url), "utf8");
  assert.ok(!src.includes("each level up to 25"), "talents tab still hard-codes the level cap");
  assert.ok(src.includes("each level up to {TALENT_LEVEL_CAP}"), "talents tab does not derive the level cap");
});

// A maxed talent (or no free points) still announced "Learn X" while
// the button was disabled — the label promised an action it can't do.
test("talent button label matches disabled state", () => {
  const src = readFileSync(new URL("../App.tsx", import.meta.url), "utf8");
  assert.ok(src.includes('d.rank >= d.max ? `${rank}, maxed`'), "maxed talent still announces Learn");
  assert.ok(src.includes('tal.free <= 0 ? `${verb} ${rank}, no points to spend`'), "talent with no points does not say so");
});

// A closed technique, or one blocked by full focus slots, still
// announced "Put X in focus" while disabled.
test("technique button label matches disabled state", () => {
  const src = readFileSync(new URL("../App.tsx", import.meta.url), "utf8");
  assert.ok(src.includes('!t.open ? `${t.name}, closed. Needs: ${t.needs}`'), "closed technique still announces Put in focus");
  assert.ok(src.includes('dis.used >= dis.slots ? `Put ${t.name} in focus, every slot is full`'), "slot-blocked technique does not say slots are full");
});

// A talent already at rank 1+ still announced "Learn X" — you can't
// learn what you know; spending the point raises its rank.
test("talent button verb matches whether the talent is known", () => {
  const src = readFileSync(new URL("../App.tsx", import.meta.url), "utf8");
  assert.ok(
    src.includes('`${verb} ${rank}, no points to spend`'),
    "no-points talent verb does not match known state",
  );
  assert.ok(
    src.includes(': `${verb} ${rank}`'),
    "talent verb does not match known state",
  );
});

// Each talent button rebuilt its "name, rank n of m" phrase three
// times and its Raise/Learn verb twice inside one aria-label.
test("talent rank phrase and verb are computed once", () => {
  const src = readFileSync(new URL("../App.tsx", import.meta.url), "utf8");
  const rank = "`${d.name}, rank ${d.rank} of ${d.max}`";
  assert.ok(src.includes(`const rank = ${rank};`), "talent rank phrase not computed once");
  assert.equal(src.split(rank).length - 1, 1, "talent rank phrase still built more than once");
  const verb = 'd.rank > 0 ? "Raise" : "Learn"';
  assert.ok(src.includes(`const verb = ${verb};`), "talent verb not computed once");
  assert.equal(src.split(verb).length - 1, 1, "talent verb still chosen more than once");
});
