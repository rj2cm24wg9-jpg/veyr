import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { needChip } from "./needChip.ts";

// A noticeboard need chip showed "Flint 1/3" and turned green at the
// count. Neither the shortfall nor "enough" was spoken.

test("a short need says how many are still wanted", () => {
  assert.deepEqual(needChip("Flint", 1, 3), {
    label: "Flint: have 1 of 3, still need 2 more",
    remaining: 2,
  });
  assert.deepEqual(needChip("Fibre", 0, 1), {
    label: "Fibre: have 0 of 1, still need 1 more",
    remaining: 1,
  });
});

test("an exact need says enough is gathered", () => {
  assert.deepEqual(needChip("Leather", 2, 2), {
    label: "Leather: have 2 of 2, enough gathered",
    remaining: 0,
  });
});

test("a surplus need says enough and clamps the remainder at zero", () => {
  assert.deepEqual(needChip("Wood", 5, 2), {
    label: "Wood: have 5 of 2, enough gathered",
    remaining: 0,
  });
  assert.equal(needChip("Copper", 100, 1).remaining, 0);
});

test("noticeboard chips keep the visible count and speak the helper label", () => {
  const src = readFileSync(new URL("./Noticeboard.tsx", import.meta.url), "utf8");
  assert.ok(src.includes('import { needChip } from "./needChip";'), "chips do not use the helper");
  assert.ok(src.includes("aria-label={chip.label}"), "chip has no accessible label");
  assert.ok(src.includes("{i.name} {i.have}/{i.n}"), "visible count changed");
  assert.ok(src.includes('className={i.have >= i.n ? "is-got" : ""}'), "is-got class changed");
  assert.equal(src.includes("still need"), false, "shortfall wording is inlined in the board");
  assert.equal(src.includes("enough gathered"), false, "enough wording is inlined in the board");
});
