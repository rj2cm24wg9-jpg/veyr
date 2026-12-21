import test from "node:test";
import assert from "node:assert/strict";
import { pieceLabel, undiscoveredLabel } from "./buildHelp.ts";

test("undiscovered pieces label agrees in number", () => {
  assert.equal(undiscoveredLabel(30, 29), "1 more piece to discover: carry new materials to see them.");
  assert.equal(undiscoveredLabel(30, 28), "2 more pieces to discover: carry new materials to see them.");
  assert.equal(undiscoveredLabel(30, 30), "");
  // The builder computed the label twice per render (guard + text)
  // and pieceKinds() three times; both are computed once now.
  const src = readFileSync(new URL("./Homestead.tsx", import.meta.url), "utf8");
  assert.equal(src.split("undiscoveredLabel(").length - 1, 1, "undiscovered label computed more than once");
  assert.equal(src.split("pieceKinds()").length - 1, 1, "piece kinds computed more than once");
});

test("build picker label names the piece and its material cost", () => {
  const names: Record<string, string> = { mat_wood: "Wood", mat_stone: "Stone" };
  assert.equal(pieceLabel("Wall", [["mat_wood", 4]], (id) => names[id]), "Wall: 4 Wood");
  assert.equal(pieceLabel("Doorway", [["mat_wood", 3], ["mat_stone", 2]], (id) => names[id]), "Doorway: 3 Wood, 2 Stone");
  assert.equal(pieceLabel("Wall", [["mat_wood", 4]], () => undefined), "Wall: 4 mat_wood");
});

import { settlementLabel } from "./buildHelp.ts";

test("settlement next-tier label says which needs are met", () => {
  assert.equal(
    settlementLabel("Camp", "Village", [{ label: "Pieces", have: 12, need: 10 }, { label: "Stations", have: 1, need: 3 }]),
    "Camp. Next: Village. Pieces 10/10, met. Stations 1/3, not met yet.",
  );
  assert.equal(settlementLabel("Town", null, []), "Town.");
});

import { costLabel } from "./buildHelp.ts";
import { readFileSync } from "node:fs";

test("build pricing label says whether each material is enough", () => {
  assert.equal(costLabel("Wood", 4, 6, false), "Wood 6 of 4 needed, enough");
  assert.equal(costLabel("Stone", 2, 1, false), "Stone 1 of 2 needed, not enough");
  assert.equal(costLabel("Wood", 2, 6, true), "Salvage returns 2 Wood");
});

import { capacityLabel } from "./buildHelp.ts";

test("capacity label says what the count and limit mean", () => {
  assert.equal(capacityLabel(12, 40, "pieces placed"), "12 of 40 pieces placed");
  assert.equal(capacityLabel(3, 20, "slots used"), "3 of 20 slots used");
  assert.equal(capacityLabel(20, 20, "slots used"), "20 of 20 slots used, full");
  const src = readFileSync(new URL("./Homestead.tsx", import.meta.url), "utf8");
  // One shared Capacity readout computes the label once for
  // aria-label and title; builder and chest headers render it.
  assert.equal(src.split("capacityLabel(count, limit, unit)").length - 1, 1, "capacity label computed more than once");
  assert.match(src, /<Capacity count=\{count\} limit=\{limit\} unit="pieces placed" \/>/);
  assert.match(src, /<Capacity count=\{stockCount\} limit=\{slots\} unit="slots used" \/>/);
  assert.ok(src.includes("const stockCount = stock.length;"), "stock count not resolved once");
  assert.ok(src.includes("const { stock, bag, name: chestName, slots } = chest;"), "chest slots not resolved once");
});

test("placement status is announced as it changes", () => {
  const src = readFileSync(new URL("./Homestead.tsx", import.meta.url), "utf8");
  assert.ok(src.includes('<p aria-live="polite" className={statusClass}>'), "placement status is not a live region");
  assert.ok(src.includes("label: costLabel(name, n, have, removing),"), "cost label not resolved once");
});

// Each picker button resolved BUILD[kind] three times per render
// (label name, label cost, visible name); one def const per piece.
// The rows then walked def.name twice and recomputed the pressed
// state inline; fields destructured once, one on const per row.
test("build picker resolves each piece definition once", () => {
  const src = readFileSync(new URL("./Homestead.tsx", import.meta.url), "utf8");
  assert.equal(src.split("BUILD[kind]").length - 1, 1, "picker resolves BUILD[kind] more than once");
  assert.ok(src.includes("const { name: pieceName, cost: pieceCost } = BUILD[kind];"), "piece fields not resolved once");
  assert.ok(src.includes("pieceLabel(pieceName, pieceCost,"), "piece label does not read the shared fields");
  assert.ok(src.includes("<span>{pieceName}</span>"), "visible piece name does not read the shared fields");
  assert.equal(src.split("def.name").length - 1, 0, "picker still walks def.name");
  assert.ok(src.includes("on: kind === selected && !removing,"), "pressed state not resolved once");
  assert.ok(src.includes("aria-pressed={on}"), "pressed state does not read the shared const");
});

// The settlement block walked home.settlement seven times per
// render (label name/next/needs, tier, heading, next name/needs);
// fields destructured once, next name/needs resolved once.
test("settlement block resolves the settlement once", () => {
  const src = readFileSync(new URL("./Homestead.tsx", import.meta.url), "utf8");
  assert.equal(src.split("home.settlement").length - 1, 1, "settlement resolved more than once");
  assert.ok(src.includes("const { name: settlementName, tier, next } = home.settlement;"), "settlement fields not resolved once");
  assert.ok(src.includes("const nextName = next?.name ?? null;"), "next name not resolved once");
  assert.ok(src.includes("const nextNeeds = next?.needs ?? [];"), "next needs not resolved once");
  assert.ok(src.includes("settlementLabel(settlementName, nextName, nextNeeds)"), "settlement label does not read the shared consts");
  assert.ok(src.includes("data-tier={tier}"), "tier does not read the shared const");
  assert.equal(src.split("settlement.name").length - 1, 0, "settlement.name still walked");
  assert.equal(src.split("next.name").length - 1, 0, "next.name still walked");
  assert.equal(src.split("next.needs").length - 1, 0, "next.needs still walked");
});

// The builder walked home.kind four times per render (selected
// piece name, picker filter, pressed state), home.count twice and
// home.known twice; one destructure resolves them all.
test("builder resolves kind, count and known once", () => {
  const src = readFileSync(new URL("./Homestead.tsx", import.meta.url), "utf8");
  assert.equal(src.split("home.kind").length - 1, 0, "builder still walks home.kind");
  assert.equal(src.split("home.count").length - 1, 0, "builder still walks home.count");
  assert.equal(src.split("home.known").length - 1, 0, "builder still walks home.known");
  assert.ok(src.includes("const { removing, valid, busy, status, kind: selected, count, limit, known, cost } = home;"), "builder does not destructure home once");
});

// The piece picker rescanned the known list for every kind on every
// render (known.includes per kind); one Set gathers it.
test("piece picker gathers known kinds in a set", () => {
  const src = readFileSync(new URL("./Homestead.tsx", import.meta.url), "utf8");
  assert.equal(src.split("known.includes").length - 1, 0, "picker still rescans known per kind");
  assert.ok(src.includes("const knownSet = new Set(known);"), "picker does not gather known once");
  assert.ok(src.includes("knownSet.has(kind)"), "picker filter does not read the set");
});

// Each cost row asked removing twice (short class, shown amount)
// and compared have < n inline; short/amount consts per row.
test("cost rows resolve short and amount once", () => {
  const src = readFileSync(new URL("./Homestead.tsx", import.meta.url), "utf8");
  assert.ok(src.includes('costClass: !removing && have < n ? "is-invalid" : "",'), "cost short state not resolved once");
  assert.ok(src.includes("text: `${name} ${removing ? `+${n}` : `${have}/${n}`}`,"), "cost amount not resolved once");
  assert.ok(src.includes('costClass: !removing && have < n ? "is-invalid" : "",'), "cost class not resolved once");
  assert.ok(src.includes("className={costClass}"), "cost class does not read the shared const");
  assert.ok(src.includes("className={costClass}>{text}</span>"), "cost text does not read the shared const");
});

// Homestead built the placement-status valid class inline in JSX
// while valid was resolved once; resolve the status class once.
test("homestead resolves status class once", () => {
  const src = readFileSync(new URL("./Homestead.tsx", import.meta.url), "utf8");
  assert.ok(src.includes('const statusClass = ["vm-build-status", valid && "is-valid"].filter(Boolean).join(" ");'), "status class not resolved once");
  assert.ok(src.includes('<p aria-live="polite" className={statusClass}>'), "status does not read statusClass");
  assert.equal(src.split('valid ? "is-valid"').length - 1, 0, "valid still branched in status class");
});

// Settlement need rows built the met class inline in JSX while met
// was resolved once; resolve the need class once per row.
test("settlement need rows resolve need class once", () => {
  const src = readFileSync(new URL("./Homestead.tsx", import.meta.url), "utf8");
  assert.ok(src.includes('needClass: have >= need ? "is-met" : "",'), "need class not resolved once");
  assert.ok(src.includes("<em key={label} className={needClass}>"), "need row does not read needClass");
  assert.equal(src.split('have >= need ? "is-met"').length - 1, 1, "met still branched outside needClass");
});

// Cost rows built the invalid class inline in JSX while short was
// resolved once; resolve the cost class once per row.
test("cost rows resolve cost class once", () => {
  const src = readFileSync(new URL("./Homestead.tsx", import.meta.url), "utf8");
  assert.ok(src.includes('costClass: !removing && have < n ? "is-invalid" : "",'), "cost class not resolved once");
  assert.ok(src.includes("className={costClass}"), "cost row does not read costClass");
  assert.equal(src.split('have < n ? "is-invalid"').length - 1, 1, "short still branched outside costClass");
});

test("builder resolves settlement need rows once", () => {
  // Need rows built met/shown/class/text inline in JSX beside
  // resolved nextNeeds; resolve needRows once.
  const src = readFileSync(new URL("./Homestead.tsx", import.meta.url), "utf8");
  assert.ok(src.includes("const needRows = nextNeeds.map(({ label, have, need }) => ({"), "need rows not resolved once");
  assert.ok(src.includes("{needRows.map(({ label, needClass, text }) => <em key={label} className={needClass}>{text}</em>)}"), "need row does not read needRows");
  assert.equal(src.split("{label} {shown}/{need}").length - 1, 0, "need text still built in JSX");
});

test("builder resolves picker rows once", () => {
  // Picker rows filtered kinds and built glyph/label/pressed inline
  // in JSX beside resolved knownSet/selected; resolve pickerRows once.
  const src = readFileSync(new URL("./Homestead.tsx", import.meta.url), "utf8");
  assert.ok(src.includes("const pickerRows = kinds.filter((kind) => knownSet.has(kind) || kind === selected).map((kind) => {"), "picker rows not resolved once");
  assert.ok(src.includes("{pickerRows.map(({ kind, Glyph, pieceName, on, label }) => <button key={kind} aria-label={label} aria-pressed={on}"), "picker row does not read pickerRows");
  assert.equal(src.split("{kinds.filter").length - 1, 0, "picker still filters in JSX");
});

test("builder resolves cost rows once", () => {
  // Cost rows built short/amount/class/label/text inline in JSX
  // beside resolved cost; resolve costRows once.
  const src = readFileSync(new URL("./Homestead.tsx", import.meta.url), "utf8");
  assert.ok(src.includes("const costRows = cost.map(({ name, n, have }) => ({"), "cost rows not resolved once");
  assert.ok(src.includes("{costRows.map(({ name, costClass, label, text }) => <span key={name} role=\"img\" aria-label={label} className={costClass}>{text}</span>)}"), "cost row does not read costRows");
  assert.equal(src.split("{cost.map").length - 1, 0, "cost still mapped in JSX");
});

test("builder resolves settlement label once", () => {
  // Settlement div called settlementLabel inline in JSX beside
  // resolved settlementName/nextName/nextNeeds; resolve once.
  const src = readFileSync(new URL("./Homestead.tsx", import.meta.url), "utf8");
  assert.ok(src.includes("const settlementAria = settlementLabel(settlementName, nextName, nextNeeds);"), "settlement label not resolved once");
  assert.ok(src.includes('aria-label={settlementAria}'), "settlement does not read settlementAria");
  assert.equal(src.split("aria-label={settlementLabel(").length - 1, 0, "settlement label still called in JSX");
});

test("builder resolves settlement next line once", () => {
  // Settlement Next line built "Next: <name> · " inline in JSX beside
  // resolved nextName; resolve nextPrefix once.
  const src = readFileSync(new URL("./Homestead.tsx", import.meta.url), "utf8");
  assert.ok(src.includes("const nextPrefix = next ? `Next: ${nextName} · ` : \"\";"), "next line not resolved once");
  assert.ok(src.includes("{next && <span>{nextPrefix}{needRows.map"), "next line does not read nextPrefix");
  assert.equal(src.split("Next: {nextName}").length - 1, 0, "next line still built in JSX");
});
