import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { PEOPLE } from "../game/cast.ts";
import { PERSON } from "./people-copy.ts";

// App.tsx is JSX, so node cannot import it; pin the swatch labels in source.
// Creator swatches announced zero-based ("skin 0") with no selected state.
test("creator swatches are labelled from 1 and announce selection", () => {
  const app = readFileSync(new URL("../App.tsx", import.meta.url), "utf8");
  for (const [field, label] of [["skin", "skin"], ["hairColor", "hair colour"], ["coat", "coat"]] as const) {
    assert.ok(app.includes(`aria-label={"${label} " + (i + 1)}`), `${label} swatches still zero-based`);
    assert.ok(app.includes(`aria-pressed={look.${field} === i}`), `${label} swatches do not announce selection`);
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

// Build, hair style and beard are no longer three rows of their own: together they are who you are (game/cast.ts),
// chosen in ui/PeoplePicker.tsx.
test("creator people announce selection and are told by name and title, name field is labelled", () => {
  const app = readFileSync(new URL("../App.tsx", import.meta.url), "utf8");
  const picker = readFileSync(new URL("./PeoplePicker.tsx", import.meta.url), "utf8");
  assert.ok(app.includes("<PeoplePicker who={who} choose={choose} />"), "creator does not offer the five people");
  assert.ok(picker.includes("aria-pressed={id === who}"), "people do not announce selection");
  assert.ok(picker.includes("aria-label={`${p.name}, ${p.role}`}"), "a person's button does not carry their name and title");
  assert.ok(picker.includes('<div ref={list} className="vm-people" role="group" aria-label="Who you are">'), "people group is unlabelled");
  assert.ok(picker.includes('<div className="vm-person" aria-live="polite" aria-atomic="true">'), "a new choice is not told to a screen reader");
  assert.ok(picker.includes("{chosen.name} <span>{chosen.role}</span>"), "what is told is not the name and title");
  // Visible label is "Name" (tied by htmlFor); an aria-label of
  // "Character name" overrides it, so voice control for "Name" misses.
  assert.ok(!app.includes('aria-label="Character name"'), "name input aria-label overrides its visible Name label");
});

test("creator people derive from PEOPLE in cast.ts, and each has words of their own", () => {
  const app = readFileSync(new URL("../App.tsx", import.meta.url), "utf8");
  const picker = readFileSync(new URL("./PeoplePicker.tsx", import.meta.url), "utf8");
  // A copied list would leave the creator missing a person cast.ts has, as the
  // copied hair styles once could.
  assert.ok(picker.includes('import { PEOPLE, type PersonId } from "../game/cast"'), "picker does not import the people from cast.ts");
  assert.ok(picker.includes("{PEOPLE.map((id) => {"), "picker does not show every person in cast.ts");
  assert.ok(!/["'](hallam|edric|aldric|corin|isolde)["']/.test(app + picker), "a person is named by hand instead of taken from cast.ts");
  assert.deepEqual(Object.keys(PERSON), PEOPLE, "the words and the people do not match");
  for (const id of PEOPLE) {
    const p = PERSON[id];
    assert.ok(p.role && p.line && p.name.includes(p.short), `${id} lacks a name, title or line`);
  }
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

test("creator takes build, hair and beard from CAST, not from copied numbers or unions", () => {
  const app = readFileSync(new URL("../App.tsx", import.meta.url), "utf8");
  // body/hair casts copied Look's unions; now a person's whole look comes
  // from cast.ts, and who is chosen is read back from the look itself.
  assert.ok(app.includes("show(kept.current[id] ?? CAST[id])"), "a person's look does not come from CAST");
  assert.ok(app.includes("const who = personOf(look);"), "who is chosen is not read from the look");
  assert.ok(!/set\(\{ (body|hair|beard):/.test(app), "the creator sets build, hair or beard by hand");
  assert.ok(!/\bas Look\[/.test(app), "the creator casts a number to a look field");
  assert.ok(!app.includes("i as 0 | 1 | 2"), "copied body/hair union cast remains");
});

test("creator confirm says why it is disabled", () => {
  const src = readFileSync(new URL("../App.tsx", import.meta.url), "utf8");
  // Confirm is only aria-disabled on an empty name, so that pressing it says
  // "Give your character a name"; its label says so beforehand.
  assert.ok(src.includes("aria-disabled={!name.trim()}"), "confirm does not announce that it is disabled");
  assert.ok(src.includes('setLocalErr(name.trim() ? "" : "Give your character a name.")'), "pressing confirm without a name says nothing");
  assert.ok(src.includes("if (!name.trim()) return;"), "confirm goes ahead without a name");
  assert.ok(src.includes('${busy ? ", working" : !name.trim() ? ", give your character a name first" : ""}'), "confirm label hides why it is disabled");
});

test("creator error is announced as an alert", () => {
  const src = readFileSync(new URL("../App.tsx", import.meta.url), "utf8");
  // A failed confirm (e.g. online create rejected) drops the error in
  // unannounced, like the WebGL failure did before it became an alert.
  assert.ok(src.includes('<p className="vm-err" role="alert">{error || localErr}</p>'), "creator error appears unannounced");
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
