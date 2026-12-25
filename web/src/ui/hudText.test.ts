import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { applyHudText, HUD_CAPTION_FONT, HUD_TEXT_SIZES, parseHudText } from "./hudText.ts";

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

test("the boss's spoken line uses the same caption step as the HUD text setting", () => {
  const css = readFileSync(new URL("../styles.css", import.meta.url), "utf8");
  const step = (size: string) => {
    const at = css.indexOf(`:root[data-hud-text="${size}"]`);
    assert.notEqual(at, -1, `no rule for ${size}`);
    const m = /--fs-caption:\s*(\d+)px/.exec(css.slice(at, at + 600));
    assert.ok(m, `${size} does not set --fs-caption`);
    return m[1];
  };
  const base = /--fs-caption:\s*(\d+)px/.exec(css)![1];
  assert.match(HUD_CAPTION_FONT, new RegExp(`var\\(--hud-caption-px, ${base}\\) / ${base}`));
  assert.match(HUD_CAPTION_FONT, /clamp\(calc\(16px /);
  assert.match(HUD_CAPTION_FONT, /calc\(3vw /);
  assert.match(HUD_CAPTION_FONT, /calc\(24px /);

  const vars = new Map<string, string>();
  const root = {
    dataset: {} as Record<string, string | undefined>,
    style: {
      setProperty: (name: string, value: string) => vars.set(name, value),
      removeProperty: (name: string) => vars.delete(name),
    },
  };
  applyHudText("large", root);
  assert.equal(vars.get("--hud-caption-px"), step("large"));
  applyHudText("largest", root);
  assert.equal(vars.get("--hud-caption-px"), step("largest"));
  applyHudText("standard", root);
  assert.equal(vars.has("--hud-caption-px"), false);
  assert.equal("hudText" in root.dataset, false);

  const app = readFileSync(new URL("../App.tsx", import.meta.url), "utf8");
  const at = app.indexOf('className="vm-bossline"');
  assert.notEqual(at, -1, "boss speech caption is not rendered");
  assert.match(app.slice(at, app.indexOf("</div>", at)), /fontSize: HUD_CAPTION_FONT/);
});
