import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";

// App.tsx is JSX, so node cannot import it; pin the gear-slot labels in source.
// Empty gear slots were focusable buttons that did nothing on click, and the
// selected slot was shown only by the "on" class.
test("gear slots announce their item and selection, empty slots are disabled", () => {
  const app = readFileSync(new URL("../App.tsx", import.meta.url), "utf8");
  assert.ok(app.includes("disabled={!filled}"), "empty gear slot is still a live dead button");
  assert.ok(app.includes("aria-pressed={on}"), "selected gear slot does not announce selection");
  assert.ok(app.includes("aria-label={slotLabel}"), "gear slot does not announce slot and item together");
});

test("gear stats stamina matches the vital bar's whole number", () => {
  const app = readFileSync(new URL("../App.tsx", import.meta.url), "utf8");
  // hud.stam is the raw float (hp is ceiled and hunger rounded by their
  // producers, stamina is not), so the stats line showed e.g. 87.342…/100
  // while the stamina bar beside it ceils to a whole number.
  assert.ok(
    app.includes("<span>Stamina {Math.max(0, Math.min(maxStam, Math.ceil(stam)))}/{maxStam}</span>"),
    "gear stats show raw float stamina",
  );
});

// The slot name was a <label> inside the slot <button>: a label with
// no labelled control, nested in interactive content. It is a plain
// span now, styled by class; the gear-tab span rule must not restyle
// it (it would turn the gold slot name muted).
test("gear slot name is a span, not a label inside the button", () => {
  const app = readFileSync(new URL("../App.tsx", import.meta.url), "utf8");
  const css = readFileSync(new URL("../styles.css", import.meta.url), "utf8");
  assert.ok(app.includes('<span className="vm-gslot-label">{label}</span>'), "gear slot name is still a label element");
  assert.ok(!app.includes("<label>{label}</label>"), "gear slot still renders a label element");
  assert.ok(css.includes(".vm-gslot .vm-gslot-label {"), "slot-name styling did not follow the span");
  assert.ok(
    css.includes("#root .vm-gear-tab .vm-gslot > span:not(.vm-gslot-label)"),
    "gear-tab span rule would restyle the slot name",
  );
});

test("gear slot resolves its shown name once, not per label and span", () => {
  const app = readFileSync(new URL("../App.tsx", import.meta.url), "utf8");
  assert.equal(app.split('it?.name ?? (isMain ? "Fists" : "Empty")').length - 1, 1, "slot name resolved more than once per slot");
  assert.ok(app.includes("const slotLabel = `${label}: ${name}`;"), "gear slot label does not read the shared name");
  assert.ok(app.includes("<span>{name}</span>"), "gear slot span does not read the shared name");
});

// Each gear slot scanned the whole item list for its worn piece
// (worn(slot) per slot, plus a separate find for the main hand);
// now worn pieces are gathered by slot in one pass.
test("gear slots gather worn pieces in one pass", () => {
  const app = readFileSync(new URL("../App.tsx", import.meta.url), "utf8");
  assert.ok(!app.includes("const worn = (slot: string)"), "worn lookup still rescans items per slot");
  assert.ok(!app.includes('all.find((i) => i.equipped'), "equipped pieces still found by rescanning items");
  assert.ok(app.includes("const wornBySlot = new Map<string, (typeof all)[number]>();"), "worn-by-slot map missing");
  assert.ok(app.includes("const it = wornBySlot.get(slot);"), "gear slot does not read the gathered map");
  assert.ok(app.includes('const main = wornBySlot.get("main");'), "main hand does not read the gathered map");
});

// Gear slots walked it.uid twice (selection compare, click select)
// and slot === "main" twice (name + icon) per render.
test("gear slot selection and main-hand flag resolve once", () => {
  const app = readFileSync(new URL("../App.tsx", import.meta.url), "utf8");
  assert.ok(app.includes("const uid = it?.uid;"), "gear uid not resolved once");
  assert.ok(app.includes("const on = filled && sel === uid;"), "gear selection not resolved once");
  assert.ok(app.includes('const isMain = slot === "main";'), "main-hand flag not resolved once");
  assert.equal(app.split("it.uid").length - 1, 0, "gear slot still walks it.uid");
});

// Set bonus rows walked b.pieces in the filter and b.name/b.text in
// the stats line; fields now destructured once in each.
test("set bonus rows resolve their fields once", () => {
  const app = readFileSync(new URL("../App.tsx", import.meta.url), "utf8");
  assert.ok(app.includes("Object.entries(SET_BONUS).filter(([k, { pieces }]) => (setCounts.get(k) ?? 0) >= pieces)"), "set filter does not destructure pieces");
  assert.ok(app.includes("sets.map(([k, { name, text }]) =>"), "set bonus row does not destructure name/text");
  assert.ok(!app.includes("{b.name}: {b.text}"), "set bonus row still walks b fields");
});

// Each gear slot built its "Slot: Item" label twice per render
// (aria-label and title); resolve it once.
test("gear slot label template is built once", () => {
  const app = readFileSync(new URL("../App.tsx", import.meta.url), "utf8");
  assert.ok(app.includes("const slotLabel = `${label}: ${name}`;"), "gear slot label not resolved once");
  assert.equal(app.split("`${label}: ${name}`").length - 1, 1, "gear slot label still built more than once");
  assert.ok(app.includes("aria-label={slotLabel}"), "gear slot aria-label does not read the shared label");
  assert.ok(app.includes("const slotTitle = filled ? slotLabel : label;") && app.includes("title={slotTitle}"), "gear slot title does not read the shared label");
});

// Each gear slot re-derived it truthiness six times (selection, name,
// disabled, click, title, icon) and walked it.name/it.id separately.
test("gear slot resolves filled gate and icon id once", () => {
  const app = readFileSync(new URL("../App.tsx", import.meta.url), "utf8");
  assert.ok(app.includes("const filled = !!it;"), "gear slot filled gate not resolved once");
  assert.ok(app.includes('const iconId = it?.id ?? (isMain ? "wpn_fists" : null);'), "gear slot icon id not resolved once");
  assert.ok(app.includes("disabled={!filled}"), "gear slot disabled does not read the shared gate");
  assert.ok(app.includes("{iconId ? <ItemIcon id={iconId} size={36} /> : <div className=\"vm-empty\" />}"), "gear slot icon does not read the shared id");
  assert.ok(!app.includes("it.name"), "gear slot still walks it.name");
  assert.ok(!app.includes("it.id"), "gear slot still walks it.id");
});

// Gear slots built their on class inline in JSX while the on gate
// was resolved once; resolve the slot class once.
test("gear slots resolve slot class once", () => {
  const src = readFileSync(new URL("../App.tsx", import.meta.url), "utf8");
  const bag = src.slice(src.indexOf("function Bag"), src.indexOf("function Shop"));
  assert.ok(bag.includes('const slotClass = ["vm-gslot", on && "on"].filter(Boolean).join(" ");'), "gear slot class not resolved once");
  assert.ok(bag.includes("<button key={slot} className={slotClass}"), "gear slot does not read slotClass");
  assert.equal(bag.split('vm-gslot ${on').length - 1, 0, "on still branched in gear slot class");
});
