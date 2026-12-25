import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { GFX_OPTIONS, QUALITIES } from "../game/engine/gfx.ts";
import { graphicsDetailPlainTitle, graphicsDetailTitle } from "./graphicsDetailTitle.ts";

// Fine-tune buttons show only the value ("Sharp", "On", "High"). Hover
// and the accessible name say which setting that value belongs to.
// "Back to plain High" does not say that the preset's own settings return.

test("a fine-tune choice is named setting, then value", () => {
  assert.equal(graphicsDetailTitle("Shadows", "High"), "Shadows: High");
  assert.equal(graphicsDetailTitle("Shadows", "Sharp"), "Shadows: Sharp");
  assert.equal(graphicsDetailTitle("Shadows", "Off"), "Shadows: Off");
  assert.equal(graphicsDetailTitle("View distance", "Farthest"), "View distance: Farthest");
  assert.equal(graphicsDetailTitle("Glow", "On"), "Glow: On");
  assert.equal(graphicsDetailTitle("Light shafts", "Off"), "Light shafts: Off");
  assert.equal(graphicsDetailTitle("Surface detail", "Finest"), "Surface detail: Finest");
  assert.equal(graphicsDetailTitle("Resolution", "Full"), "Resolution: Full");
  assert.equal(graphicsDetailTitle("Adaptive resolution", "On"), "Adaptive resolution: On");
  assert.equal(graphicsDetailTitle("A: B", "C: D"), "A: B: C: D");
  assert.equal(graphicsDetailTitle("", "High"), ": High");
  assert.equal(graphicsDetailTitle("Shadows", ""), "Shadows: ");
});

test("every listed graphics option uses that same setting-and-value title", () => {
  assert.ok(GFX_OPTIONS.length > 0);
  for (const o of GFX_OPTIONS) {
    assert.ok(o.values.length > 0, o.key);
    for (const [, text] of o.values) {
      assert.equal(graphicsDetailTitle(o.label, text), `${o.label}: ${text}`, `${o.key} ${text}`);
    }
  }
  assert.equal(graphicsDetailTitle("Shadows", "Sharp"), "Shadows: Sharp");
});

test("back to plain says it restores that quality preset", () => {
  assert.equal(graphicsDetailPlainTitle("High"), "Restores the plain High quality preset");
  assert.equal(graphicsDetailPlainTitle("Low"), "Restores the plain Low quality preset");
  const app = readFileSync(new URL("../App.tsx", import.meta.url), "utf8");
  const declared = app.match(/const QUALITY_LABEL: Record<Quality, string> = \{([^}]+)\}/);
  assert.ok(declared, "quality labels missing");
  const names = [...declared[1].matchAll(/:\s*"([^"]+)"/g)].map((hit) => hit[1]);
  assert.equal(names.length, QUALITIES.length, "a quality preset has no display name");
  for (const name of names) {
    assert.equal(graphicsDetailPlainTitle(name), `Restores the plain ${name} quality preset`, name);
  }
  assert.equal(graphicsDetailPlainTitle("Plain High"), "Restores the plain Plain High quality preset");
});

test("fine-tune buttons and the plain button share one title for hover and screen readers", () => {
  const src = readFileSync(new URL("./GraphicsDetail.tsx", import.meta.url), "utf8");
  assert.ok(
    src.includes('import { graphicsDetailPlainTitle, graphicsDetailTitle } from "./graphicsDetailTitle";'),
    "detail does not use the title helper",
  );
  assert.ok(src.includes("const title = graphicsDetailTitle(o.label, text);"), "a choice title is not computed once");
  assert.equal(src.split("graphicsDetailTitle(").length - 1, 1, "choice title is computed more than once");
  assert.ok(src.includes("title={title} aria-label={title}"), "hover and screen reader names can drift");
  assert.ok(src.includes("const plainTitle = graphicsDetailPlainTitle(name);"), "plain reset title is not the helper");
  assert.equal(src.split("graphicsDetailPlainTitle(").length - 1, 1, "plain title is computed more than once");
  assert.ok(src.includes("title={plainTitle} aria-label={plainTitle}"), "plain hover and screen reader names can drift");
  assert.ok(src.includes(">Back to plain {name}</button>"), "visible plain label changed");
  assert.ok(src.includes("onClick={() => api.setQuality(quality)}"), "plain reset no longer restores the preset");
  assert.ok(src.includes("onClick={() => api.setGfx({ [o.key]: v })}"), "a choice no longer sets that graphics value");
  assert.ok(src.includes("aria-pressed={gfx[o.key] === v}"), "selection is no longer announced");
  assert.ok(src.includes('role="group" aria-label={o.label}'), "the value group lost its setting name");
  assert.ok(src.includes("{text}"), "visible value text changed");
  assert.ok(
    src.includes('o.values.filter(([v]) => o.key !== "scale" || Number(v) <= 1 || sharper)'),
    "sharper-than-the-screen resolution choices are no longer hidden",
  );
  assert.equal(
    src.includes("aria-pressed={gfx[o.key] === v} onClick={() => api.setGfx({ [o.key]: v })}>"),
    false,
    "choice button still has no title",
  );
  assert.equal(
    src.includes('<button className="vm-mbtn small" onClick={() => api.setQuality(quality)}>Back to plain {name}</button>'),
    false,
    "plain button still has no title",
  );
  assert.ok(
    src.includes('<button className="vm-mbtn small" title={plainTitle} aria-label={plainTitle} onClick={() => api.setQuality(quality)}>Back to plain {name}</button>'),
    "plain button lost its class, handler or visible words",
  );
});
