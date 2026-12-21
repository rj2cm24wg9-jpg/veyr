import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";

// Selecting a hotbar slot by number key or wheel showed the item
// name in a label marked aria-hidden, so the change was never
// announced unless focus happened to be on the slot button.
// Hotbar.tsx is JSX, so pin the wiring in source.
test("hotbar selection label is a live region, not aria-hidden", () => {
  const src = readFileSync(new URL("./Hotbar.tsx", import.meta.url), "utf8");
  assert.ok(src.includes('<div className="vm-hot-label" role="status"'), "selection label is not announced");
  assert.ok(!src.includes('className="vm-hot-label" aria-hidden'), "selection label is still aria-hidden");
});

// Each slot resolved its key number three times per render (aria-label,
// title, visible key chip); now one const per slot.
test("hotbar slot key is resolved once per slot", () => {
  const src = readFileSync(new URL("./Hotbar.tsx", import.meta.url), "utf8");
  assert.equal(src.split("hotbarKey(i)").length - 1, 1, "slot key must be computed once");
  assert.ok(src.includes("const k = hotbarKey(i);"), "slot key const missing");
});

// The bar aliased hotbarKey to a local `key` and walked bar.selected
// for both the selection key and the press-again hint.
test("hotbar uses hotbarKey directly and resolves the selected slot once", () => {
  const src = readFileSync(new URL("./Hotbar.tsx", import.meta.url), "utf8");
  assert.ok(!src.includes("const key = hotbarKey;"), "pointless key alias remains");
  assert.ok(src.includes("const selected = bar?.selected ?? -1;"), "selected slot not resolved once");
  assert.equal(src.split("bar.selected").length - 1, 0, "selected still walked");
  assert.ok(src.includes("const k = hotbarKey(i);"), "slot key const missing");
});

// Empty slots were focusable buttons, but Game.hotbarSelect returns
// early on an empty slot — a dead tab stop that promised selection.
test("empty hotbar slots are disabled, filled slots are not", () => {
  const src = readFileSync(new URL("./Hotbar.tsx", import.meta.url), "utf8");
  assert.ok(src.includes("const filled = !!id;"), "filled gate not resolved from id");
  assert.ok(src.includes("disabled={!filled}"), "empty hotbar slot is still a focusable dead button");
});

// Slot rows walked s.id/s.name/s.count/s.selected/s.kind repeatedly
// per render (class, label, title, icon, name, count); fields resolve
// once per slot.
test("hotbar slot fields resolve once per slot", () => {
  const src = readFileSync(new URL("./Hotbar.tsx", import.meta.url), "utf8");
  const rows = src.slice(src.indexOf("slots.map"), src.indexOf("vm-hot-label"));
  assert.ok(rows.includes("const { id, name, count, selected: slotSelected, equipped, kind } = s;"), "slot fields not resolved once");
  for (const field of ["s.id", "s.name", "s.count", "s.selected", "s.equipped", "s.kind"]) {
    assert.equal(rows.split(field).length - 1, 0, `${field} still walked in slot rows`);
  }
  assert.ok(rows.includes('const isConsumable = kind === "consumable";'), "consumable flag not resolved once");
});

// The selection label walked selectedSlot.id/name/kind inline after
// selectedId was already resolved; fields resolve once.
test("hotbar selected slot fields resolve once", () => {
  const src = readFileSync(new URL("./Hotbar.tsx", import.meta.url), "utf8");
  assert.ok(src.includes("const selectedName = selectedSlot?.name ?? \"\";"), "selected name not resolved once");
  assert.ok(src.includes("const selectedConsumable = selectedSlot?.kind === \"consumable\";"), "selected kind not resolved once");
  for (const walk of ["selectedSlot.name", "selectedSlot.kind"]) {
    assert.equal(src.split(walk).length - 1, 0, `${walk} still walked`);
  }
});

// Slot rows compared count > 1 twice (aria-label stack, count
// badge); resolve the many gate once.
test("hotbar slot many gate is resolved once", () => {
  const src = readFileSync(new URL("./Hotbar.tsx", import.meta.url), "utf8");
  assert.ok(src.includes("const many = count > 1;"), "many gate not resolved once");
  assert.equal(src.split("count > 1").length - 1, 1, "count gate re-derived outside its const");
  assert.ok(src.includes("{many && <span"), "count badge does not gate on many");
});

// The bar walked bar.slots three times per render (selected slot,
// any-filled gate, slot rows); resolve the slots once.
test("hotbar slots resolve once", () => {
  const src = readFileSync(new URL("./Hotbar.tsx", import.meta.url), "utf8");
  assert.ok(src.includes("const slots = bar?.slots ?? [];"), "slots not resolved once");
  assert.equal(src.split("bar.slots").length - 1, 0, "bar.slots still walked outside its const");
  assert.ok(src.includes("const selectedSlot = slots[selected];"), "selected slot not from the const");
  assert.ok(src.includes("if (!bar || !slots.some((s) => s.id)) return null;"), "any-filled gate not from the const");
  assert.ok(src.includes("{slots.map((s, i) => {"), "slot rows not from the const");
});

// Slot rows re-derived id truthiness five times (disabled, empty
// class, aria-label, title, icon gate); resolve the filled gate once.
test("hotbar slot filled gate is resolved once", () => {
  const src = readFileSync(new URL("./Hotbar.tsx", import.meta.url), "utf8");
  assert.ok(src.includes("const filled = !!id;"), "filled gate not resolved once");
  assert.ok(src.includes("disabled={!filled}"), "disabled does not read filled");
  assert.ok(src.includes('!filled && "is-empty"'), "empty class does not read filled");
  assert.ok(src.includes("const slotLabel = filled ?"), "aria-label does not read filled");
  assert.ok(src.includes("const slotTitle = filled ? name"), "title does not read filled");
  assert.ok(src.includes("{filled ? ("), "icon gate does not read filled");
});

// Slot rows built the selected/equipped/empty/consumable class
// inline in JSX; resolve the slot class once.
test("hotbar slot class is resolved once", () => {
  const src = readFileSync(new URL("./Hotbar.tsx", import.meta.url), "utf8");
  assert.ok(src.includes('const slotClass = ["vm-hot-slot", slotSelected && "is-selected", equipped && "is-equipped", !filled && "is-empty", isConsumable && "is-consumable"].filter(Boolean).join(" ");'), "slot class not resolved once");
  assert.ok(src.includes("className={slotClass}"), "slot does not read slotClass");
  assert.equal(src.split('slotSelected ? " is-selected"').length - 1, 0, "selected still branched in slot class");
});

// The selection label faded to opacity 0 after 2.5s but stayed in
// the accessibility tree as a status region, so browsing read a
// name that was no longer on screen. Visibility now resets during
// render on selection change (so the live region still announces
// the new name) and the faded label is aria-hidden.
test("hotbar selection label is aria-hidden once faded out", () => {
  const src = readFileSync(new URL("./Hotbar.tsx", import.meta.url), "utf8");
  assert.ok(src.includes('role="status" aria-hidden={!visible}'), "faded selection label still in the accessibility tree");
  assert.ok(src.includes("if (prevKey !== selectionKey)"), "visibility does not reset synchronously on selection change");
  assert.ok(src.includes("setVisible(!!selectedId);"), "selection change does not restore visibility before commit");
  assert.ok(src.includes("window.setTimeout(() => setVisible(false), 2500)"), "fade timer missing");
});

// Slot rows built the accessible label and title inline in JSX beside
// resolved filled/name/many/equipped/consumable/key; resolve once.
test("hotbar slot label and title resolve once", () => {
  const src = readFileSync(new URL("./Hotbar.tsx", import.meta.url), "utf8");
  assert.ok(src.includes("const slotLabel = filled ?"), "slot label not resolved once");
  assert.ok(src.includes("const slotTitle = filled ? name : `Slot ${k}`;"), "slot title not resolved once");
  assert.ok(src.includes("aria-label={slotLabel}"), "slot does not read slotLabel");
  assert.ok(src.includes("title={slotTitle}"), "slot does not read slotTitle");
  assert.ok(!src.includes("aria-label={filled ?"), "slot label still inline");
});

// The selection label built its consumable use hint inline in JSX
// beside resolved touch/selected; resolve once.
test("hotbar resolves consumable use hint once", () => {
  const src = readFileSync(new URL("./Hotbar.tsx", import.meta.url), "utf8");
  assert.ok(src.includes('const useHint = touch ? "Tap again to use" : `Press ${hotbarKey(selected)} again to use`;'), "use hint not resolved once");
  assert.ok(src.includes("{useHint}"), "selection label does not read useHint");
  assert.ok(!src.includes('{touch ? "Tap again to use"'), "use hint still inline");
});

// Slot rows built the count text twice, once in the accessible
// label and once visible; resolve countText once and share it.
test("hotbar slot count text resolves once", () => {
  const src = readFileSync(new URL("./Hotbar.tsx", import.meta.url), "utf8");
  assert.ok(src.includes("const countText = `×${count}`;"), "count text not resolved once");
  assert.ok(src.includes("${many ? ` ${countText}` : \"\"}"), "slot label does not read countText");
  assert.ok(src.includes("<span className=\"vm-hot-count\">{countText}</span>"), "visible count does not read countText");
  assert.ok(!src.includes("×{count}"), "visible count still inline");
});

// The selection label branched its transform and opacity inline in
// the style beside resolved docked/visible; resolve both once.
test("hotbar selection label resolves transform and opacity once", () => {
  const src = readFileSync(new URL("./Hotbar.tsx", import.meta.url), "utf8");
  assert.ok(src.includes('const labelTransform = docked ? "translate(-50%, -50%)" : "translateX(-50%)";'), "label transform not resolved once");
  assert.ok(src.includes("const labelOpacity = visible ? 1 : 0;"), "label opacity not resolved once");
  assert.ok(src.includes("transform: labelTransform,"), "label style does not read labelTransform");
  assert.ok(src.includes("opacity: labelOpacity,"), "label style does not read labelOpacity");
  assert.ok(!src.includes('transform: docked ?'), "label transform still inline");
});
