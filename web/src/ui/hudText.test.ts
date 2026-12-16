import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { applyHudText, HUD_TEXT_SIZES, parseHudText } from "./hudText.ts";

test("unknown or missing stored sizes read as standard", () => {
  for (const raw of [null, undefined, "", "huge", "LARGE", 2]) assert.equal(parseHudText(raw), "standard");
  for (const size of HUD_TEXT_SIZES) assert.equal(parseHudText(size), size);
});

test("standard writes no attribute; the larger sizes write theirs and standard clears it again", () => {
  const root = { dataset: {} as Record<string, string | undefined> };
  applyHudText("standard", root);
  assert.equal("hudText" in root.dataset, false);
  applyHudText("largest", root);
  assert.equal(root.dataset.hudText, "largest");
  applyHudText("standard", root);
  assert.equal("hudText" in root.dataset, false);
});

test("the stylesheet has a rule for every non-standard size, and each step is not smaller than the last", () => {
  const css = readFileSync(new URL("../styles.css", import.meta.url), "utf8");
  const micro = (size: string) => {
    const at = css.indexOf(`:root[data-hud-text="${size}"]`);
    assert.notEqual(at, -1, `no rule for ${size}`);
    const m = /--fs-micro:\s*(\d+)px/.exec(css.slice(at, at + 600));
    assert.ok(m, `${size} does not set --fs-micro`);
    return Number(m[1]);
  };
  const base = Number(/--fs-micro:\s*(\d+)px/.exec(css)![1]);
  assert.ok(micro("large") > base);
  assert.ok(micro("largest") >= micro("large"));
});
