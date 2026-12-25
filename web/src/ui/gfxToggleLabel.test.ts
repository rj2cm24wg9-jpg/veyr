import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { gfxToggleLabel } from "./gfxToggleLabel.ts";

// Fine-tune On/Off buttons show only "On" or "Off". The row names the
// setting, but a hover said nothing, and the button's own name did not
// say which setting was on or off. aria-pressed still says which choice
// is selected; this string is the setting and the on/off choice.

test("an On choice names the setting and on", () => {
  assert.equal(gfxToggleLabel("Glow", true), "Glow, on");
  assert.equal(gfxToggleLabel("Reflections", true), "Reflections, on");
  assert.equal(gfxToggleLabel("Adaptive resolution", true), "Adaptive resolution, on");
  assert.equal(gfxToggleLabel("Light shafts", true), "Light shafts, on");
});

test("an Off choice names the setting and off", () => {
  assert.equal(gfxToggleLabel("Glow", false), "Glow, off");
  assert.equal(gfxToggleLabel("Reflections", false), "Reflections, off");
  assert.equal(gfxToggleLabel("Adaptive resolution", false), "Adaptive resolution, off");
  assert.equal(gfxToggleLabel("Light shafts", false), "Light shafts, off");
});

test("the words stay the setting, then on or off", () => {
  assert.equal(gfxToggleLabel("On", true), "On, on");
  assert.equal(gfxToggleLabel("off", false), "off, off");
  assert.equal(gfxToggleLabel("", true), ", on");
  assert.equal(gfxToggleLabel("Light shafts", true), "Light shafts, on");
  assert.notEqual(gfxToggleLabel("Glow", true), "Glow, off");
  assert.notEqual(gfxToggleLabel("Glow", false), "Glow, On");
});

test("fine-tune On/Off buttons use the helper for the hover title and the spoken name", () => {
  const src = readFileSync(new URL("./GraphicsDetail.tsx", import.meta.url), "utf8");
  assert.ok(src.includes('import { gfxToggleLabel } from "./gfxToggleLabel";'), "fine-tune does not use the toggle label");
  assert.equal(src.split("gfxToggleLabel(").length - 1, 1, "toggle name computed more than once");
  assert.ok(
    src.includes('const choice = typeof v === "boolean" ? gfxToggleLabel(o.label, v) : undefined;'),
    "only On/Off choices (boolean values) take the setting name",
  );
  assert.ok(src.includes("const selected = gfx[o.key] === v;"), "selected state not resolved once");
  assert.ok(
    src.includes("title={choice} aria-label={choice} aria-pressed={selected}"),
    "hover title or spoken name is not the shared setting and on/off state",
  );
  assert.ok(
    src.includes('className={selected ? "on" : ""}') && src.includes("onClick={() => api.setGfx({ [o.key]: v })}"),
    "choice class or handler changed",
  );
  assert.ok(src.includes("{text}"), "visible On/Off text changed");
  assert.ok(src.includes('aria-label={o.label}'), "the row group no longer names the setting");
  assert.ok(src.includes("Back to plain {name}"), "preset reset button changed");
  assert.equal(src.includes("aria-checked"), false, "On/Off choices are buttons and keep aria-pressed");
});
