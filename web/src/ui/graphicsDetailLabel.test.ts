import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { QUALITIES } from "../game/engine/gfx.ts";
import { graphicsDetailSummaryLabel } from "./graphicsDetailLabel.ts";

// The fine-tune summary says "Fine-tune" or "Fine-tune (N changed)".
// Hover and the accessible name say these are that preset's graphics
// settings, and that N of them differ from the plain preset. The value
// buttons and "Back to plain" keep their own names.

const qualityNames = () => {
  const app = readFileSync(new URL("../App.tsx", import.meta.url), "utf8");
  const declared = app.match(/const QUALITY_LABEL: Record<Quality, string> = \{([^}]+)\}/);
  assert.ok(declared, "quality labels missing");
  const names = [...declared[1].matchAll(/:\s*"([^"]+)"/g)].map((hit) => hit[1]);
  assert.equal(names.length, QUALITIES.length, "a quality preset has no display name");
  return names;
};

test("fine-tune with nothing changed names that preset's graphics settings", () => {
  assert.equal(
    graphicsDetailSummaryLabel(0, "High"),
    "Fine-tune individual graphics settings for the plain High preset",
  );
  assert.equal(
    graphicsDetailSummaryLabel(0, "Low"),
    "Fine-tune individual graphics settings for the plain Low preset",
  );
  for (const name of qualityNames()) {
    assert.equal(
      graphicsDetailSummaryLabel(0, name),
      `Fine-tune individual graphics settings for the plain ${name} preset`,
      name,
    );
    assert.equal(graphicsDetailSummaryLabel(-1, name), graphicsDetailSummaryLabel(0, name), name);
    assert.equal(graphicsDetailSummaryLabel(Number.NaN, name), graphicsDetailSummaryLabel(0, name), name);
  }
  assert.equal(
    graphicsDetailSummaryLabel(0, "Plain High"),
    "Fine-tune individual graphics settings for the plain Plain High preset",
  );
});

test("a changed count says how many settings differ from that preset", () => {
  assert.equal(
    graphicsDetailSummaryLabel(1, "High"),
    "Fine-tune (1 changed): 1 setting differs from the plain High preset",
  );
  assert.equal(
    graphicsDetailSummaryLabel(1, "Low"),
    "Fine-tune (1 changed): 1 setting differs from the plain Low preset",
  );
  assert.equal(
    graphicsDetailSummaryLabel(3, "Cinematic"),
    "Fine-tune (3 changed): 3 settings differ from the plain Cinematic preset",
  );
  assert.equal(
    graphicsDetailSummaryLabel(2.9, "Ultra"),
    "Fine-tune (2 changed): 2 settings differ from the plain Ultra preset",
  );
  for (const name of qualityNames()) {
    assert.ok(graphicsDetailSummaryLabel(1, name).startsWith("Fine-tune (1 changed)"), name);
    assert.ok(graphicsDetailSummaryLabel(4, name).includes(`from the plain ${name} preset`), name);
    assert.equal(graphicsDetailSummaryLabel(4, name).includes("4 settings differ"), true, name);
  }
});

test("the summary shares one name for hover and screen readers", () => {
  const src = readFileSync(new URL("./GraphicsDetail.tsx", import.meta.url), "utf8");
  assert.ok(
    src.includes('import { graphicsDetailSummaryLabel } from "./graphicsDetailLabel";'),
    "summary does not use the label helper",
  );
  assert.ok(
    src.includes("const summaryLabel = graphicsDetailSummaryLabel(changed, name);"),
    "summary label is not computed once from the changed count and the preset name",
  );
  assert.equal(src.split("graphicsDetailSummaryLabel(").length - 1, 1, "summary label is computed more than once");
  assert.ok(
    src.includes('<summary title={summaryLabel} aria-label={summaryLabel}>Fine-tune{changed ? ` (${changed} changed)` : ""}</summary>'),
    "hover and screen reader names can drift, or the visible summary changed",
  );
  assert.ok(src.includes("aria-pressed={gfx[o.key] === v}"), "selection is no longer announced");
  assert.ok(src.includes('role="group" aria-label={o.label}'), "the value group lost its setting name");
  assert.ok(src.includes("{text}"), "visible value text changed");
  assert.ok(
    src.includes('o.values.filter(([v]) => o.key !== "scale" || Number(v) <= 1 || sharper)'),
    "sharper-than-the-screen resolution choices are no longer hidden",
  );
  assert.ok(
    src.includes('<button key={text} className={gfx[o.key] === v ? "on" : ""} aria-pressed={gfx[o.key] === v} onClick={() => api.setGfx({ [o.key]: v })}>'),
    "a choice no longer sets that graphics value, or its visible name changed",
  );
  assert.ok(src.includes("onClick={() => api.setQuality(quality)}"), "plain reset no longer restores the preset");
  assert.ok(
    src.includes('<button className="vm-mbtn small" onClick={() => api.setQuality(quality)}>Back to plain {name}</button>'),
    "plain reset label or handler changed",
  );
});
