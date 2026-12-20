import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";

// Chest withdraw buttons show "×n" stored but announced only
// "Take <name>", so the stored count was visual-only. Homestead.tsx
// is JSX, so pin the label in source.
test("chest withdraw announces the stored count", () => {
  const src = readFileSync(new URL("./Homestead.tsx", import.meta.url), "utf8");
  assert.ok(!src.includes("aria-label={`Take ${name}`}"), "withdraw label still hides count");
  assert.ok(src.includes("aria-label={`Take ${name}, ${n} stored"), "withdraw label missing stored count");
});

test("place button names the piece and why it is disabled", () => {
  const src = readFileSync(new URL("./Homestead.tsx", import.meta.url), "utf8");
  // "Place piece" never said which piece, and a disabled button still
  // promised the action while the reason sat in the status line.
  assert.ok(src.includes("`Place ${BUILD[home.kind].name}`"), "place label does not name the piece");
  assert.ok(src.includes('home.busy ? ", busy"'), "place label hides busy state");
  assert.ok(src.includes('home.status || "not ready"'), "place label hides invalid reason");
});

test("chest buttons announce busy while disabled", () => {
  const src = readFileSync(new URL("./Homestead.tsx", import.meta.url), "utf8");
  // Both directions disable on home.busy but labels promised the action.
  assert.ok(src.includes('stored${home.busy ? ", busy" : ""}'), "withdraw label hides busy");
  assert.ok(src.includes('Store ${name}${home.busy ? ", busy" : ""}'), "deposit label hides busy");
});

test("rotate and salvage buttons name the piece and mode change", () => {
  const src = readFileSync(new URL("./Homestead.tsx", import.meta.url), "utf8");
  // Rotate was bare while Place beside it names the piece; Salvage
  // kept saying "Salvage mode" while already in salvage mode.
  assert.ok(src.includes("aria-label={`Rotate ${BUILD[home.kind].name}`}"), "rotate label does not name the piece");
  assert.ok(src.includes('aria-label={home.removing ? "Leave salvage mode" : "Enter salvage mode"}'), "salvage label does not name the mode change");
});

test("close chest and homestead entry name what they open and close", () => {
  const src = readFileSync(new URL("./Homestead.tsx", import.meta.url), "utf8");
  // Close was generic beside the named chest dialog; the entry button
  // announced its key hint as part of its name.
  assert.ok(src.includes("aria-label={`Close ${home.chest.name}`}"), "close label does not name the chest");
  assert.ok(src.includes('aria-label="Open homestead building"'), "entry label includes the key hint");
});
