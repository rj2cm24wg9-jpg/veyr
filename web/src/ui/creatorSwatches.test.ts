import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";

// App.tsx is JSX, so node cannot import it; pin the swatch labels in source.
// Creator swatches announced zero-based ("skin 0") with no selected state.
test("creator swatches are labelled from 1 and announce selection", () => {
  const app = readFileSync(new URL("../App.tsx", import.meta.url), "utf8");
  for (const [field, label] of [["skin", "skin"], ["hairColor", "hair colour"], ["coat", "coat"]] as const) {
    assert.ok(app.includes(`const swatchLabel = "${label} " + (i + 1);`), `${label} swatches still zero-based`);
    assert.ok(app.includes("aria-label={swatchLabel}"), `${label} swatches do not read swatchLabel`);
    assert.ok(app.includes(`const on = ${field} === i;`), `${label} swatches do not announce selection`);
  }
});

test("creator palettes derive from look.ts, not copied hex arrays", () => {
  const app = readFileSync(new URL("../App.tsx", import.meta.url), "utf8");
  // App copied SKINS/HAIRS/COATS/BODY_NAMES from look.ts; retuning a
  // palette there would leave the creator swatches showing old colours.
  assert.ok(app.includes('from "./game/look"'), "App does not import creator palettes from look.ts");
  assert.ok(!/const SKINS = \["#/.test(app), "App still hard-codes skin hexes");
  assert.ok(!/const BODIES = \[/.test(app), "App still copies BODY_NAMES");
});

test("creator hair and beard segments announce selection, name field is labelled", () => {
  const app = readFileSync(new URL("../App.tsx", import.meta.url), "utf8");
  assert.ok(app.includes('const on = hair === i;'), "hair styles do not announce selection");
  assert.ok(app.includes('aria-pressed={cleanShaven}'), "clean-shaven does not announce selection");
  assert.ok(app.includes('aria-pressed={bearded}'), "bearded does not announce selection");
  assert.ok(app.includes('aria-label="Hair style"'), "hair segment group is unlabelled");
  assert.ok(app.includes('aria-label="Beard"'), "beard segment group is unlabelled");
  // Visible label is "Name" (tied by htmlFor); an aria-label of
  // "Character name" overrides it, so voice control for "Name" misses.
  assert.ok(!app.includes('aria-label="Character name"'), "name input aria-label overrides its visible Name label");
});

test("creator hair style labels derive from HAIR_STYLES in look.ts", () => {
  const app = readFileSync(new URL("../App.tsx", import.meta.url), "utf8");
  // App copied the style list as STYLES; adding/renaming a style in look.ts
  // would leave the creator showing stale labels (or miss a style entirely).
  assert.ok(app.includes("HAIR_STYLES"), "App does not derive hair styles from look.ts");
  assert.ok(!/const STYLES = \["Tied"/.test(app), "App still hard-codes hair style labels");
});

test("creator default look is single-sourced as DEFAULT_LOOK", () => {
  const app = readFileSync(new URL("../App.tsx", import.meta.url), "utf8");
  // The default look literal was copied into the creator useState beside
  // DEFAULT_LOOK; retuning the default would leave the two disagreeing.
  assert.equal(app.split("{ body: 1, skin: 1, hair: 0, hairColor: 1, coat: 0, beard: 0 }").length - 1, 1,
    "default look literal copied more than once in App");
  assert.ok(app.includes("useState<Look>({ ...DEFAULT_LOOK })"), "creator does not start from DEFAULT_LOOK");
});

test("creator index casts derive from the Look type, not copied unions", () => {
  const app = readFileSync(new URL("../App.tsx", import.meta.url), "utf8");
  // body/hair casts copied Look's unions; widening Look in look.ts would
  // leave the creator casting to the old, narrower union.
  assert.ok(app.includes('i as Look["body"]'), "body cast still copies the union");
  assert.ok(app.includes('i as Look["hair"]'), "hair cast still copies the union");
  assert.ok(!app.includes("i as 0 | 1 | 2"), "copied body/hair union cast remains");
});

test("creator confirm says why it is disabled", () => {
  const src = readFileSync(new URL("../App.tsx", import.meta.url), "utf8");
  // Confirm disables on an empty name, but the click handler that set
  // "Give your character a name" can never fire while disabled.
  assert.ok(src.includes('const confirmLabel = `${confirm}${busy ? ", working" : !hasName ? ", give your character a name first" : ""}`;'), "confirm label hides why it is disabled");
  assert.ok(src.includes("aria-label={confirmLabel}"), "confirm button does not read confirmLabel");
});

test("creator error is announced as an alert", () => {
  const src = readFileSync(new URL("../App.tsx", import.meta.url), "utf8");
  // A failed confirm (e.g. online create rejected) drops the error in
  // unannounced, like the WebGL failure did before it became an alert.
  assert.ok(src.includes('<p className="vm-err" role="alert">{shownError}</p>'), "creator error appears unannounced");
});

test("creator swatch groups are named like the segment groups", () => {
  const src = readFileSync(new URL("../App.tsx", import.meta.url), "utf8");
  // Build/Hair style/Beard segments are named groups; the skin, hair
  // colour and coat swatch rows were bare divs, so a screen reader
  // heard "skin 1" with no group context.
  for (const label of ["Skin", "Hair colour", "Coat"]) {
    assert.ok(src.includes(`<div className="vm-swatches" role="group" aria-label="${label}">`), `${label} swatch group is unlabelled`);
  }
});

test("creator Name label is tied to its input", () => {
  const src = readFileSync(new URL("../App.tsx", import.meta.url), "utf8");
  // The label sat beside the input with no htmlFor/id pair, so clicking
  // "Name" did not focus the field like a label should.
  assert.ok(src.includes('<label htmlFor="vm-creator-name">Name</label>'), "Name label not tied to input");
  assert.ok(src.includes('id="vm-creator-name"'), "name input has no id for its label");
});

test("creator resolves whether a name is given once", () => {
  const src = readFileSync(new URL("../App.tsx", import.meta.url), "utf8");
  const creator = src.slice(src.indexOf("function Creator("), src.indexOf("function ", src.indexOf("function Creator(") + 10));
  assert.ok(creator.includes("const hasName = name.trim().length > 0;"), "name check is not resolved once");
  assert.equal(creator.split("name.trim()").length - 1, 1, "name is trimmed more than once");
  assert.ok(creator.includes("disabled={busy || !hasName}"), "confirm gate does not read the resolved check");
});

// Creator beard buttons each compared look.beard twice per render
// (class + aria-pressed, for both values).
test("creator resolves beard selection once", () => {
  const app = readFileSync(new URL("../App.tsx", import.meta.url), "utf8");
  assert.ok(app.includes("const cleanShaven = beard === 0;"), "cleanShaven not resolved once");
  assert.ok(app.includes("const bearded = beard === 1;"), "bearded not resolved once");
  assert.equal(app.split("look.beard").length - 1, 0, "look.beard still walked outside the destructure");
});

// Creator Build/Hair segment buttons each compared look.body/look.hair
// twice per row (class + aria-pressed).
test("creator resolves build and hair selection once per row", () => {
  const app = readFileSync(new URL("../App.tsx", import.meta.url), "utf8");
  assert.ok(app.includes("const on = body === i;"), "build selection not resolved once");
  assert.ok(app.includes("const on = hair === i;"), "hair selection not resolved once");
  assert.equal(app.split("look.body ===").length - 1, 0, "look.body still compared outside the destructure");
  assert.equal(app.split("look.hair ===").length - 1, 0, "look.hair still compared outside the destructure");
});

// Creator skin/hair-colour/coat swatches each compared look.<field>
// twice per row (class + aria-pressed).
test("creator resolves swatch selection once per row", () => {
  const app = readFileSync(new URL("../App.tsx", import.meta.url), "utf8");
  for (const field of ["skin", "hairColor", "coat"]) {
    assert.ok(app.includes(`const on = ${field} === i;`), `${field} selection not resolved once`);
    assert.equal(app.split(`look.${field} ===`).length - 1, 0, `look.${field} still compared outside the destructure`);
  }
});

// Creator resolved error || localErr twice per render (alert gate + text).
test("creator resolves shown error once", () => {
  const src = readFileSync(new URL("../App.tsx", import.meta.url), "utf8");
  const creator = src.slice(src.indexOf("function Creator("), src.indexOf("function ", src.indexOf("function Creator(") + 10));
  assert.ok(creator.includes("const shownError = error || localErr;"), "shown error is not resolved once");
  assert.equal(creator.split("error || localErr").length - 1, 1, "error fallback still resolved outside the const");
  assert.ok(creator.includes('{shownError && <p className="vm-err" role="alert">{shownError}</p>}'), "alert does not read the resolved error");
});

// Creator walked look.<field> seven times per render (build, skin,
// hair, hair colour, beard x2, coat selection compares); destructure
// the fields once beside hasName.
test("creator resolves look fields once", () => {
  const src = readFileSync(new URL("../App.tsx", import.meta.url), "utf8");
  const creator = src.slice(src.indexOf("function Creator("), src.indexOf("function Compass"));
  assert.ok(creator.includes("const { body, skin, hair, hairColor, coat, beard } = look;"), "look fields not resolved once");
  for (const field of ["body", "skin", "hair", "hairColor", "coat", "beard"])
    assert.equal(creator.split(`look.${field}`).length - 1, 0, `look.${field} still walked outside the destructure`);
  assert.ok(creator.includes("const cleanShaven = beard === 0;"), "cleanShaven does not read the beard const");
  assert.ok(creator.includes("const on = body === i;"), "build selection does not read the body const");
});

// Creator segment/swatch rows built their on class inline in JSX
// while selection was resolved once; resolve each row class once.
test("creator resolves segment and swatch classes once", () => {
  const src = readFileSync(new URL("../App.tsx", import.meta.url), "utf8");
  const creator = src.slice(src.indexOf("function Creator("), src.indexOf("function Compass"));
  assert.equal(creator.split('const onClass = on ? "on" : "";').length - 1, 5, "creator row classes not resolved once per row map");
  assert.equal(creator.split('className={on ? "on" : ""}').length - 1, 0, "creator on class still branched in JSX");
  assert.ok(creator.includes('const cleanClass = cleanShaven ? "on" : "";'), "clean-shaven class not resolved once");
  assert.ok(creator.includes('const beardedClass = bearded ? "on" : "";'), "bearded class not resolved once");
  assert.ok(creator.includes("className={cleanClass}"), "clean-shaven button does not read cleanClass");
  assert.ok(creator.includes("className={beardedClass}"), "bearded button does not read beardedClass");
});

// Creator swatch rows built their accessible label inline in JSX
// beside the resolved onClass; resolve each swatch label once.
test("creator resolves swatch labels once", () => {
  const src = readFileSync(new URL("../App.tsx", import.meta.url), "utf8");
  const creator = src.slice(src.indexOf("function Creator("), src.indexOf("function Compass"));
  assert.ok(creator.includes('const swatchLabel = "skin " + (i + 1);'), "skin swatch label not resolved once");
  assert.ok(creator.includes('const swatchLabel = "hair colour " + (i + 1);'), "hair colour swatch label not resolved once");
  assert.ok(creator.includes('const swatchLabel = "coat " + (i + 1);'), "coat swatch label not resolved once");
  assert.equal(creator.split("aria-label={swatchLabel}").length - 1, 3, "swatch buttons do not read swatchLabel");
  assert.equal(creator.split('aria-label={"').length - 1, 0, "swatch label still built in JSX");
});

// Creator confirm button built its disabled-reason label inline in
// JSX beside resolved busy/hasName; resolve confirmLabel once.
test("creator resolves confirm label once", () => {
  const src = readFileSync(new URL("../App.tsx", import.meta.url), "utf8");
  const creator = src.slice(src.indexOf("function Creator("), src.indexOf("function Compass"));
  assert.ok(creator.includes('const confirmLabel = `${confirm}${busy ? ", working" : !hasName ? ", give your character a name first" : ""}`;'), "confirm label not resolved once");
  assert.ok(creator.includes("aria-label={confirmLabel}"), "confirm button does not read confirmLabel");
});

// Creator confirm button built its visible text inline in JSX
// beside resolved busy/confirmLabel; resolve confirmText once.
test("creator resolves confirm text once", () => {
  const src = readFileSync(new URL("../App.tsx", import.meta.url), "utf8");
  const creator = src.slice(src.indexOf("function Creator("), src.indexOf("function Compass"));
  assert.ok(creator.includes('const confirmText = busy ? "…" : confirm;'), "confirm text not resolved once");
  assert.ok(creator.includes("{confirmText}"), "confirm button does not read confirmText");
  assert.equal(creator.split('{busy ? "…" : confirm}').length - 1, 0, "confirm text still branched in JSX");
});
