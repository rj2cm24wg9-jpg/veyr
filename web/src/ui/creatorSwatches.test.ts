import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";

// The creator is the hero picker (CHAR-HEROES). HeroPicker.tsx is JSX, so node cannot import it; pin the swatch labels in source.
// Creator swatches announced zero-based ("skin 0") with no selected state.
test("creator swatches are labelled from 1 and announce selection", () => {
  const app = readFileSync(new URL("./HeroPicker.tsx", import.meta.url), "utf8");
  for (const [field, label] of [["skin", "skin"], ["hairColor", "hair colour"], ["coat", ""]] as const) {
    // the main cloth is named after what it dresses (coat, cloak, tabard)
    const said = label ? `aria-label={"${label} " + (i + 1)}` : 'aria-label={SLOT_LABEL[hero.colourSlot] + " colour " + (i + 1)}';
    assert.ok(app.includes(said), `${field} swatches still zero-based`);
    assert.ok(app.includes(`aria-pressed={look.${field} === i}`), `${field} swatches do not announce selection`);
  }
});

test("creator palettes derive from look.ts, not copied hex arrays", () => {
  const app = readFileSync(new URL("./HeroPicker.tsx", import.meta.url), "utf8");
  // App copied SKINS/HAIRS/COATS/BODY_NAMES from look.ts; retuning a
  // palette there would leave the creator swatches showing old colours.
  assert.ok(app.includes('from "../game/look"'), "App does not import creator palettes from look.ts");
  assert.ok(!/const SKINS = \["#/.test(app), "App still hard-codes skin hexes");
  assert.ok(!/const BODIES = \[/.test(app), "App still copies BODY_NAMES");
});

test("creator hair and beard segments announce selection, name field is labelled", () => {
  const app = readFileSync(new URL("./HeroPicker.tsx", import.meta.url), "utf8");
  assert.ok(app.includes('aria-pressed={look.hair === i}'), "hair styles do not announce selection");
  assert.ok(app.includes('aria-pressed={look.beard === 0}'), "clean-shaven does not announce selection");
  assert.ok(app.includes('aria-pressed={look.beard === 1}'), "bearded does not announce selection");
  assert.ok(app.includes('aria-label="Hair style"'), "hair segment group is unlabelled");
  assert.ok(app.includes('aria-label="Beard"'), "beard segment group is unlabelled");
  // Visible label is "Name" (tied by htmlFor); an aria-label of
  // "Character name" overrides it, so voice control for "Name" misses.
  assert.ok(!app.includes('aria-label="Character name"'), "name input aria-label overrides its visible Name label");
});

test("creator hair style labels derive from HAIR_STYLES in look.ts", () => {
  const app = readFileSync(new URL("./HeroPicker.tsx", import.meta.url), "utf8");
  // App copied the style list as STYLES; adding/renaming a style in look.ts
  // would leave the creator showing stale labels (or miss a style entirely).
  assert.ok(app.includes("HAIR_STYLES"), "App does not derive hair styles from look.ts");
  assert.ok(!/const STYLES = \["Tied"/.test(app), "App still hard-codes hair style labels");
});

test("creator default look is single-sourced as DEFAULT_LOOK", () => {
  const picker = readFileSync(new URL("./HeroPicker.tsx", import.meta.url), "utf8");
  const app = readFileSync(new URL("../App.tsx", import.meta.url), "utf8");
  // The default look literal was once copied into the creator beside
  // DEFAULT_LOOK; retuning the default would leave the two disagreeing.
  for (const src of [picker, app]) assert.ok(!src.includes("{ body: 1, skin:"), "a look literal is copied");
  assert.ok(app.includes("const DEFAULT_LOOK: Look = heroLook(0);"), "default look is not the first hero's");
  assert.ok(app.includes("initial={DEFAULT_LOOK}"), "creator does not start from DEFAULT_LOOK");
  assert.ok(picker.includes("const start = initial ?? "), "creator ignores the look it is given");
});

test("creator heroes announce selection and come from the roster", () => {
  const picker = readFileSync(new URL("./HeroPicker.tsx", import.meta.url), "utf8");
  assert.ok(picker.includes('role="listbox" aria-label="Heroes"'), "hero roster is unlabelled");
  assert.ok(picker.includes("aria-selected={i === idx}"), "heroes do not announce selection");
  assert.ok(picker.includes("PICKABLE.includes(cur) ? PICKABLE"), "roster is not drawn from heroes.ts");
});

test("creator index casts derive from the Look type, not copied unions", () => {
  const app = readFileSync(new URL("./HeroPicker.tsx", import.meta.url), "utf8");
  // body/hair casts copied Look's unions; widening Look in look.ts would
  // leave the creator casting to the old, narrower union.
  assert.ok(app.includes('i as Look["body"]'), "body cast still copies the union");
  assert.ok(app.includes('i as Look["hair"]'), "hair cast still copies the union");
  assert.ok(!app.includes("i as 0 | 1 | 2"), "copied body/hair union cast remains");
});

test("creator confirm says why it is disabled", () => {
  const src = readFileSync(new URL("./HeroPicker.tsx", import.meta.url), "utf8");
  // Confirm disables on an empty name, but the click handler that set
  // "Give your character a name" can never fire while disabled.
  assert.ok(src.includes('${busy ? ", working" : needsName ? ", give your character a name first" : ""}'), "confirm label hides why it is disabled");
});

test("creator error is announced as an alert", () => {
  const src = readFileSync(new URL("./HeroPicker.tsx", import.meta.url), "utf8");
  // A failed confirm (e.g. online create rejected) drops the error in
  // unannounced, like the WebGL failure did before it became an alert.
  assert.ok(src.includes('<p className="vm-err" role="alert">{error || localErr}</p>'), "creator error appears unannounced");
});

test("creator swatch groups are named like the segment groups", () => {
  const src = readFileSync(new URL("./HeroPicker.tsx", import.meta.url), "utf8");
  // Build/Hair style/Beard segments are named groups; the skin, hair
  // colour and coat swatch rows were bare divs, so a screen reader
  // heard "skin 1" with no group context.
  for (const label of ['vm-swatches small" role="group" aria-label="Skin"', 'vm-swatches small" role="group" aria-label="Hair colour"', 'vm-swatches" role="group" aria-label={SLOT_LABEL[hero.colourSlot]}']) {
    assert.ok(src.includes(`<div className="${label}>`), `${label} swatch group is unlabelled`);
  }
});

test("creator Name label is tied to its input", () => {
  const src = readFileSync(new URL("./HeroPicker.tsx", import.meta.url), "utf8");
  // The label sat beside the input with no htmlFor/id pair, so clicking
  // "Name" did not focus the field like a label should.
  assert.ok(src.includes('<label htmlFor="vm-creator-name">Name</label>'), "Name label not tied to input");
  assert.ok(src.includes('id="vm-creator-name"'), "name input has no id for its label");
});
