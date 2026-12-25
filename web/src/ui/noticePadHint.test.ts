import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { noticePadHint } from "./noticePadHint.ts";

// The open board had no controller line. Menus confirm on A and leave on B.

test("a controller is told which face takes a notice and which leaves", () => {
  assert.equal(noticePadHint(true), "A chooses or takes a notice. B goes back.");
  assert.equal(noticePadHint(false), "");
});

test("the open board shows that line from the helper, and only while a pad is in use", () => {
  const src = readFileSync(new URL("./Noticeboard.tsx", import.meta.url), "utf8");
  assert.ok(src.includes('import { noticePadHint } from "./noticePadHint";'), "board does not use the hint helper");
  assert.ok(src.includes("const padHint = noticePadHint(hud.pad);"), "hint is not taken from the pad flag");
  assert.ok(
    src.includes('{padHint && <p className="vm-nb-lead">{padHint}</p>}'),
    "hint is not shown in the board lead style",
  );
  assert.equal(src.includes("A chooses or takes a notice. B goes back."), false, "wording is copied into the board");
});
