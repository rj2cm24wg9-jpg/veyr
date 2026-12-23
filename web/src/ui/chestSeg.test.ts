import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";

// Chest withdraw buttons show "×n" stored but announced only
// "Take <name>", so the stored count was visual-only. The chest screen
// is Storage.tsx (JSX), so pin the labels in source: both the take-one
// and the take-all button carry the name and the stored count.
const storage = () => readFileSync(new URL("./Storage.tsx", import.meta.url), "utf8");
test("chest withdraw announces the stored count", () => {
  const src = storage();
  assert.ok(!src.includes("aria-label={`Take ${name}`}"), "withdraw label still hides count");
  assert.ok(src.includes("aria-label={`Take 1 ${name}, ${n} stored"), "take-one label missing stored count");
  assert.ok(src.includes("aria-label={`Take all ${name}, ${n} stored"), "take-all label missing stored count");
});

test("place button names the piece and why it is disabled", () => {
  const src = readFileSync(new URL("./Homestead.tsx", import.meta.url), "utf8");
  // "Place piece" never said which piece, and a disabled button still
  // promised the action while the reason sat in the status line.
  assert.ok(src.includes("`Place ${piece}`"), "place label does not name the piece");
  assert.ok(src.includes('busy ? ", busy"'), "place label hides busy state");
  assert.ok(src.includes('status || "not ready"'), "place label hides invalid reason");
});

test("chest buttons announce busy while disabled", () => {
  const src = storage();
  // Both directions disable while busy but labels promised the action.
  assert.equal(src.split('stored${busy ? ", busy" : ""}').length - 1, 2, "a withdraw label hides busy");
  assert.equal(src.split('chest" : ""}${busy ? ", busy" : ""}').length - 1, 2, "a deposit label hides busy");
  assert.ok(src.includes("aria-label={`Store 1 ${name}"), "store-one label does not name the item");
  assert.ok(src.includes("aria-label={`Store all ${name}"), "store-all label does not name the item");
});

test("rotate and salvage buttons name the piece and mode change", () => {
  const src = readFileSync(new URL("./Homestead.tsx", import.meta.url), "utf8");
  // Rotate was bare while Place beside it names the piece; Salvage
  // kept saying "Salvage mode" while already in salvage mode.
  assert.ok(src.includes("aria-label={`Rotate ${piece}`}"), "rotate label does not name the piece");
  assert.ok(src.includes('aria-label={removing ? "Leave salvage mode" : "Enter salvage mode"}'), "salvage label does not name the mode change");
});

test("close chest and homestead entry name what they open and close", () => {
  const src = readFileSync(new URL("./Homestead.tsx", import.meta.url), "utf8");
  // Close was generic beside the named chest dialog; the entry button
  // announced its key hint as part of its name.
  assert.ok(storage().includes("aria-label={`Close ${chest.name}`}"), "close label does not name the chest");
  assert.ok(src.includes('aria-label="Open homestead building"'), "entry label includes the key hint");
});

test("homestead readout labels carry roles so they are announced", () => {
  const src = readFileSync(new URL("./Homestead.tsx", import.meta.url), "utf8");
  // Capacity, settlement and cost readouts carried aria-labels on
  // generic spans/divs with no role, so screen readers ignored them;
  // the piece picker group label likewise.
  // Capacity readouts share the Capacity component, which carries
  // the role; the builder header and both chest screen counts render it.
  const capacity = readFileSync(new URL("./Capacity.tsx", import.meta.url), "utf8");
  assert.ok(capacity.includes('<span role="img" aria-label={label} title={label}>'), "capacity readout lacks role");
  assert.equal((src.match(/<Capacity count=/g) ?? []).length, 1, "builder capacity readout missing");
  assert.equal((storage().match(/<Capacity count=/g) ?? []).length, 2, "chest screen capacity readouts missing");
  assert.ok(src.includes('<div className="vm-build-picker" role="group" aria-label="Building pieces">'), "picker label has no role");
  assert.ok(src.includes('<div className="vm-settlement" role="img" aria-label={settlementLabel'), "settlement label has no role");
  assert.ok(src.includes('<span key={name} role="img" aria-label={costLabel'), "cost readout lacks role");
});

test("build pricing readout is a named group", () => {
  const src = readFileSync(new URL("./Homestead.tsx", import.meta.url), "utf8");
  // The cost spans are labelled one by one, but the readout itself was
  // an unlabelled div, so nothing tied them to the selected piece (or
  // to salvage returns while removing).
  assert.ok(
    src.includes('role="group" aria-label={removing ? "Salvage returns" : `${piece} cost`}'),
    "pricing readout group is unlabelled",
  );
});

// The map hands focus back to whatever opened it when it closes; the
// chest took focus on open (autoFocus) but dropped it on the document
// body when it closed. The chest is its own component (Storage) so
// mount means open, and its Close button uses the shared panel-focus hook.
test("chest restores focus to its opener on close", () => {
  const src = storage();
  assert.ok(src.includes("export function Storage("), "chest is not its own component");
  assert.ok(readFileSync(new URL("./Homestead.tsx", import.meta.url), "utf8").includes("if (home.chest) return <Storage "), "homestead does not hand the open chest to its screen");
  assert.ok(
    src.includes("const closeRef = usePanelFocus<HTMLButtonElement>();"),
    "chest close button does not use the panel-focus hook",
  );
  assert.ok(
    src.includes("<button ref={closeRef} aria-label={`Close ${chest.name}`}"),
    "chest close button is not the hook's focus target",
  );
  assert.ok(!src.includes("autoFocus"), "chest still relies on autoFocus with no restore");
  const hook = readFileSync(new URL("./usePanelFocus.ts", import.meta.url), "utf8");
  assert.ok(hook.includes("const opener = document.activeElement;"), "hook does not capture the opener");
  assert.ok(hook.includes("opener.isConnected"), "hook does not guard a disconnected opener");
});

// The builder resolved BUILD[home.kind].name four times per render:
// pricing group, pricing heading, Rotate label and Place label.
test("builder resolves the selected piece name once", () => {
  const src = readFileSync(new URL("./Homestead.tsx", import.meta.url), "utf8");
  assert.ok(src.includes("const piece = BUILD[selected].name;"), "piece name not resolved once");
  assert.equal(src.split("BUILD[selected]").length - 1, 1, "piece name still resolved more than once");
});

// ChestPanel walked home.chest nine times per render (name x3,
// stock x3, slots, bag x2).
test("chest panel resolves the chest once", () => {
  const src = storage();
  assert.ok(src.includes("const chest = home.chest;"), "chest not resolved once");
  // Entry check in Homestead + the const in Storage; nothing else walks it.
  const entry = readFileSync(new URL("./Homestead.tsx", import.meta.url), "utf8");
  assert.equal(entry.split("home.chest").length - 1, 1, "homestead walks the chest more than once");
  assert.equal(src.split("home.chest").length - 1, 1, "chest still walked more than once");
});

// The builder walked home.removing twelve times per render (plus
// valid/busy/status); now destructured once. The chest screen reads
// home.busy in its own file (Storage.tsx), checked below.
test("builder resolves removing/valid/busy/status once", () => {
  const src = readFileSync(new URL("./Homestead.tsx", import.meta.url), "utf8");
  assert.ok(src.includes("const { removing, valid, busy, status, kind: selected, count, limit, known, cost } = home;"), "builder fields not resolved once");
  assert.equal(src.split("home.removing").length - 1, 0, "removing still walked");
  assert.equal(src.split("home.valid").length - 1, 0, "valid still walked");
  assert.equal(src.split("home.status").length - 1, 0, "status still walked");
});

// ChestPanel walked home.busy four times per render (both disabled
// gates and both busy labels) and chest.stock/chest.bag twice each
// (empty check + list); now resolved once.
test("chest panel resolves busy, stock and bag once", () => {
  const src = storage();
  assert.ok(src.includes("const { busy } = home;"), "chest busy not resolved once");
  assert.ok(src.includes("const { stock, bag } = chest;"), "chest stock/bag not resolved once");
  assert.equal(src.split("home.busy").length - 1, 0, "busy still walked");
  assert.equal(src.split("chest.stock").length - 1, 0, "stock still walked");
  assert.equal(src.split("chest.bag").length - 1, 0, "bag still walked");
});
