import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";

// Chest withdraw buttons show "×n" stored but announced only
// "Take <name>", so the stored count was visual-only. Homestead.tsx
// is JSX, so pin the label in source.
test("chest withdraw announces the stored count", () => {
  const src = readFileSync(new URL("./Homestead.tsx", import.meta.url), "utf8");
  assert.ok(!src.includes("aria-label={`Take ${name}`}"), "withdraw label still hides count");
  assert.ok(src.includes("takeLabel: `Take ${name}, ${n} stored${busySuffix}`,"), "withdraw label missing stored count");
  assert.ok(src.includes("aria-label={takeLabel}"), "withdraw button does not read takeLabel");
});

test("place button names the piece and why it is disabled", () => {
  const src = readFileSync(new URL("./Homestead.tsx", import.meta.url), "utf8");
  // "Place piece" never said which piece, and a disabled button still
  // promised the action while the reason sat in the status line.
  assert.ok(src.includes('const placeLabel = removing ? "Remove piece" : `Place ${piece}`;'), "place label does not name the piece");
  assert.ok(src.includes('busy ? ", busy"'), "place label hides busy state");
  assert.ok(src.includes('status || "not ready"'), "place label hides invalid reason");
});

test("chest buttons announce busy while disabled", () => {
  const src = readFileSync(new URL("./Homestead.tsx", import.meta.url), "utf8");
  // Both directions disable while busy but labels promised the action.
  assert.ok(src.includes('const busySuffix = busy ? ", busy" : "";'), "busy suffix not resolved once");
  assert.ok(src.includes("stored${busySuffix}"), "withdraw label hides busy");
  assert.ok(src.includes("storeLabel: `Store ${name}${busySuffix}`,"), "deposit label hides busy");
  assert.ok(src.includes("aria-label={storeLabel}"), "deposit button does not read storeLabel");
});

test("rotate and salvage buttons name the piece and mode change", () => {
  const src = readFileSync(new URL("./Homestead.tsx", import.meta.url), "utf8");
  // Rotate was bare while Place beside it names the piece; Salvage
  // kept saying "Salvage mode" while already in salvage mode.
  assert.ok(src.includes("const rotateLabel = `Rotate ${piece}`;"), "rotate label does not name the piece");
  assert.ok(src.includes("aria-label={rotateLabel}"), "rotate button does not read rotateLabel");
  assert.ok(src.includes('const salvageLabel = removing ? "Leave salvage mode" : "Enter salvage mode";'), "salvage label does not name the mode change");
});

test("close chest and homestead entry name what they open and close", () => {
  const src = readFileSync(new URL("./Homestead.tsx", import.meta.url), "utf8");
  // Close was generic beside the named chest dialog; the entry button
  // announced its key hint as part of its name.
  assert.ok(src.includes("const closeLabel = `Close ${chestName}`;"), "close label does not name the chest");
  assert.ok(src.includes("aria-label={closeLabel}"), "close button does not read closeLabel");
  assert.ok(src.includes('aria-label="Open homestead building"'), "entry label includes the key hint");
});

test("homestead readout labels carry roles so they are announced", () => {
  const src = readFileSync(new URL("./Homestead.tsx", import.meta.url), "utf8");
  // Capacity, settlement and cost readouts carried aria-labels on
  // generic spans/divs with no role, so screen readers ignored them;
  // the piece picker group label likewise.
  // Capacity readouts share the Capacity component, which carries
  // the role; builder and chest headers both render it.
  assert.ok(src.includes('<span role="img" aria-label={label} title={label}>'), "capacity readout lacks role");
  assert.equal((src.match(/<Capacity count=/g) ?? []).length, 2, "capacity readouts missing");
  assert.ok(src.includes('<div className="vm-build-picker" role="group" aria-label="Building pieces">'), "picker label has no role");
  assert.ok(src.includes('<div className="vm-settlement" role="img" aria-label={settlementAria}'), "settlement label has no role");
  assert.ok(src.includes('<span key={name} role="img" aria-label={label} className={costClass}>'), "cost readout lacks role");
});

test("build pricing readout is a named group", () => {
  const src = readFileSync(new URL("./Homestead.tsx", import.meta.url), "utf8");
  // The cost spans are labelled one by one, but the readout itself was
  // an unlabelled div, so nothing tied them to the selected piece (or
  // to salvage returns while removing).
  assert.ok(
    src.includes('role="group" aria-label={pricingLabel}') && src.includes('const pricingLabel = removing ? "Salvage returns" : `${piece} cost`;'),
    "pricing readout group is unlabelled",
  );
});

// The map hands focus back to whatever opened it when it closes; the
// chest took focus on open (autoFocus) but dropped it on the document
// body when it closed. The chest is its own component now so mount
// means open, and its Close button uses the shared panel-focus hook.
test("chest restores focus to its opener on close", () => {
  const src = readFileSync(new URL("./Homestead.tsx", import.meta.url), "utf8");
  assert.ok(src.includes("function ChestPanel("), "chest is not its own component");
  assert.ok(
    src.includes("const closeRef = usePanelFocus<HTMLButtonElement>();"),
    "chest close button does not use the panel-focus hook",
  );
  assert.ok(
    src.includes("<button ref={closeRef} aria-label={closeLabel}"),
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
  const src = readFileSync(new URL("./Homestead.tsx", import.meta.url), "utf8");
  assert.ok(src.includes("const chest = home.chest;"), "chest not resolved once");
  // Entry check in Homestead + the const; nothing else walks it.
  assert.equal(src.split("home.chest").length - 1, 2, "chest still walked more than once");
});

// The builder walked home.removing twelve times per render (plus
// valid/busy/status); now destructured once. ChestPanel keeps
// home.busy, so that walk remains.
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
  const src = readFileSync(new URL("./Homestead.tsx", import.meta.url), "utf8");
  assert.ok(src.includes("const { busy } = home;"), "chest busy not resolved once");
  assert.ok(src.includes("const { stock, bag, name: chestName, slots } = chest;"), "chest stock/bag not resolved once");
  assert.equal(src.split("home.busy").length - 1, 0, "busy still walked");
  assert.equal(src.split("chest.stock").length - 1, 0, "stock still walked");
  assert.equal(src.split("chest.bag").length - 1, 0, "bag still walked");
});

// Settlement need rows walked n.label/n.have/n.need repeatedly per
// render (key, met class, label, progress); fields resolve once.
test("settlement need rows resolve their fields once", () => {
  const src = readFileSync(new URL("./Homestead.tsx", import.meta.url), "utf8");
  assert.ok(src.includes("const needRows = nextNeeds.map(({ label, have, need }) => ({"), "need fields not resolved once");
  for (const field of ["n.label", "n.have", "n.need"]) {
    assert.equal(src.split(field).length - 1, 0, `${field} still walked in need rows`);
  }
});

// ChestPanel still walked chest.name x3 (dialog label, heading,
// close label), chest.slots and stock.length x2 (capacity, empty
// note); resolve the fields and count once.
test("chest panel resolves name, slots and stock count once", () => {
  const src = readFileSync(new URL("./Homestead.tsx", import.meta.url), "utf8");
  assert.ok(src.includes("const { stock, bag, name: chestName, slots } = chest;"), "chest fields not resolved once");
  assert.ok(src.includes("const stockCount = stock.length;"), "stock count not resolved once");
  for (const field of ["chest.name", "chest.slots", "stock.length"]) {
    assert.equal(src.split(field).length - 1, field === "stock.length" ? 1 : 0, `${field} still walked in ChestPanel`);
  }
});

// Need rows compared have/need for the met class and again inside
// Math.min for the shown progress; resolve both once per row.
test("settlement need rows resolve met and shown once", () => {
  const src = readFileSync(new URL("./Homestead.tsx", import.meta.url), "utf8");
  assert.ok(src.includes('needClass: have >= need ? "is-met" : "",'), "met not resolved once");
  assert.ok(src.includes("text: `${label} ${Math.min(have, need)}/${need}`,"), "shown not resolved once");
  assert.equal(src.split("have >= need").length - 1, 1, "have/need compared more than once");
  assert.equal(src.split("Math.min(have, need)").length - 1, 1, "shown progress computed more than once");
});

// Chest stock/bag labels each built the busy suffix inline;
// resolve it once in ChestPanel.
test("chest panel resolves busy suffix once", () => {
  const src = readFileSync(new URL("./Homestead.tsx", import.meta.url), "utf8");
  const chest = src.slice(src.indexOf("function ChestPanel"));
  assert.ok(chest.includes('const busySuffix = busy ? ", busy" : "";'), "busy suffix not resolved once");
  assert.equal(chest.split('busy ? ", busy"').length - 1, 1, "busy suffix built more than once in ChestPanel");
});

// Builder action buttons re-derived removing for the salvage label,
// place label and place face; resolve the action labels once.
test("builder resolves action labels once", () => {
  const src = readFileSync(new URL("./Homestead.tsx", import.meta.url), "utf8");
  assert.ok(src.includes('const salvageLabel = removing ? "Leave salvage mode" : "Enter salvage mode";'), "salvage label not resolved once");
  assert.ok(src.includes('const placeVerb = removing ? "Remove" : "Place";'), "place verb not resolved once");
  assert.ok(src.includes('const placeLabel = removing ? "Remove piece" : `Place ${piece}`;'), "place label not resolved once");
  assert.ok(src.includes("aria-label={salvageLabel}"), "salvage button does not read salvageLabel");
  assert.ok(src.includes("const placeActionLabel = `${placeLabel}"), "place action label does not read placeLabel");
  assert.ok(src.includes("aria-label={placeActionLabel}"), "place button does not read placeActionLabel");
  assert.ok(src.includes(">{placeVerb} <kbd>"), "place face does not read placeVerb");
});

// Builder Rotate/Place buttons built their accessible labels inline
// in JSX beside the resolved salvage/place labels; resolve both once.
test("builder resolves rotate and place action labels once", () => {
  const src = readFileSync(new URL("./Homestead.tsx", import.meta.url), "utf8");
  assert.ok(src.includes("const rotateLabel = `Rotate ${piece}`;"), "rotate label not resolved once");
  assert.ok(src.includes('const placeActionLabel = `${placeLabel}${busy ? ", busy" : !valid ? `, ${status || "not ready"}` : ""}`;'), "place action label not resolved once");
  assert.ok(src.includes("aria-label={rotateLabel}"), "rotate button does not read rotateLabel");
  assert.ok(src.includes("aria-label={placeActionLabel}"), "place button does not read placeActionLabel");
  assert.ok(!src.includes("aria-label={`Rotate ${piece}`}"), "rotate label still inline");
  assert.ok(!src.includes("aria-label={`${placeLabel}"), "place action label still inline");
});

// Chest close/take/store buttons built their accessible labels inline
// in JSX beside the resolved chest name and busy suffix; resolve once.
test("chest panel resolves close take and store labels once", () => {
  const src = readFileSync(new URL("./Homestead.tsx", import.meta.url), "utf8");
  const chest = src.slice(src.indexOf("function ChestPanel"));
  assert.ok(chest.includes("const closeLabel = `Close ${chestName}`;"), "close label not resolved once");
  assert.ok(chest.includes("aria-label={closeLabel}"), "close button does not read closeLabel");
  assert.ok(chest.includes("takeLabel: `Take ${name}, ${n} stored${busySuffix}`,"), "take label not resolved once");
  assert.ok(chest.includes("aria-label={takeLabel}"), "withdraw button does not read takeLabel");
  assert.ok(chest.includes("storeLabel: `Store ${name}${busySuffix}`,"), "store label not resolved once");
  assert.ok(chest.includes("aria-label={storeLabel}"), "deposit button does not read storeLabel");
  assert.ok(!chest.includes("aria-label={`Close ${chestName}`}"), "close label still inline");
  assert.ok(!chest.includes("aria-label={`Take ${name}"), "take label still inline");
  assert.ok(!chest.includes("aria-label={`Store ${name}"), "store label still inline");
});

// The pricing group built its label, title and heading inline in JSX
// beside resolved removing/piece; resolve them once.
test("pricing group label title and heading resolve once", () => {
  const src = readFileSync(new URL("./Homestead.tsx", import.meta.url), "utf8");
  assert.ok(src.includes('const pricingLabel = removing ? "Salvage returns" : `${piece} cost`;'), "pricing label not resolved once");
  assert.ok(src.includes('const pricingTitle = removing ? "Half of each material, rounded down" : "Available / needed";'), "pricing title not resolved once");
  assert.ok(src.includes('const pricingHeading = removing ? "Salvage" : piece;'), "pricing heading not resolved once");
  assert.ok(src.includes('role="group" aria-label={pricingLabel} title={pricingTitle}'), "pricing group does not read the consts");
  assert.ok(src.includes("<strong>{pricingHeading}</strong>"), "pricing heading does not read the const");
  assert.ok(!src.includes('aria-label={removing ? "Salvage returns"'), "pricing label still inline");
});

// The builder built its status line and aim help inline in JSX beside
// resolved status/removing/pad; resolve both once.
test("builder resolves status text and aim help once", () => {
  const src = readFileSync(new URL("./Homestead.tsx", import.meta.url), "utf8");
  assert.ok(src.includes('const statusText = status || (removing ? "Ready to salvage" : "Ready to place");'), "status text not resolved once");
  assert.ok(src.includes("const helpText = pad ?"), "aim help not resolved once");
  assert.ok(src.includes('className={statusClass}>{statusText}</p>'), "status line does not read statusText");
  assert.ok(src.includes('<small className="vm-build-help">{helpText}</small>'), "aim help does not read helpText");
  assert.ok(!src.includes('{status || (removing ?'), "status text still inline");
  assert.ok(!src.includes('{pad ? "Right stick to aim'), "aim help still inline");
});

// Homestead built its entry/rotate/place key hints inline in JSX from
// pad; resolve each key hint once.
test("homestead resolves entry rotate and place key hints once", () => {
  const src = readFileSync(new URL("./Homestead.tsx", import.meta.url), "utf8");
  assert.ok(src.includes('const entryKey = pad ? "L3" : key("build");'), "entry key not resolved once");
  assert.ok(src.includes('const rotateKey = pad ? "Y" : key("rotate");'), "rotate key not resolved once");
  assert.ok(src.includes('const placeKey = pad ? "A" : key("place");'), "place key not resolved once");
  assert.ok(src.includes("<kbd>{entryKey}</kbd>"), "entry does not read entryKey");
  assert.ok(src.includes("<kbd>{rotateKey}</kbd>"), "rotate does not read rotateKey");
  assert.ok(src.includes("<kbd>{placeKey}</kbd>"), "place does not read placeKey");
  assert.equal(src.split('{pad ? "L3"').length - 1, 0, "entry key still branched in JSX");
  assert.equal(src.split('{pad ? "Y"').length - 1, 0, "rotate key still branched in JSX");
  assert.equal(src.split('{pad ? "A"').length - 1, 0, "place key still branched in JSX");
});

test("capacity resolves its visible fraction once", () => {
  // Capacity built its visible count/limit fraction inline in JSX
  // beside resolved label; resolve capacityText once.
  const src = readFileSync(new URL("./Homestead.tsx", import.meta.url), "utf8");
  assert.ok(src.includes("const capacityText = `${count} / ${limit}`;"), "capacity text not resolved once");
  assert.ok(src.includes("title={label}>{capacityText}</span>"), "capacity does not read capacityText");
  assert.equal(src.split("{count} / {limit}").length - 1, 0, "capacity fraction still built in JSX");
});

test("chest panel resolves stock rows once", () => {
  // Stock rows built take label/count inline in JSX beside resolved
  // stock/busySuffix; resolve stockRows once.
  const src = readFileSync(new URL("./Homestead.tsx", import.meta.url), "utf8");
  assert.ok(src.includes("const stockRows = stock.map(({ id, name, n }) => ({"), "stock rows not resolved once");
  assert.ok(src.includes("{stockRows.map(({ id, name, countText, takeLabel }) => <button key={id} disabled={busy} onClick={() => api.chest(\"withdraw\", id)} aria-label={takeLabel}>{name} <span>{countText}</span></button>)}"), "stock row does not read stockRows");
  assert.equal(src.split("{stock.map").length - 1, 0, "stock still mapped in JSX");
});

test("chest panel resolves bag rows once", () => {
  // Bag rows built store label inline in JSX beside resolved
  // bag/busySuffix; resolve bagRows once.
  const src = readFileSync(new URL("./Homestead.tsx", import.meta.url), "utf8");
  assert.ok(src.includes("const bagRows = bag.map(({ id, name }) => ({"), "bag rows not resolved once");
  assert.ok(src.includes("{bagRows.map(({ id, name, storeLabel }) => <button key={id} disabled={busy} onClick={() => api.chest(\"deposit\", id)} aria-label={storeLabel}>{name}<span>↙</span></button>)}"), "bag row does not read bagRows");
  assert.equal(src.split("{bag.map").length - 1, 0, "bag still mapped in JSX");
});

test("builder resolves salvage key hint once", () => {
  // Salvage button built its key hint inline in JSX beside resolved
  // rotateKey/placeKey; resolve salvageKey once.
  const src = readFileSync(new URL("./Homestead.tsx", import.meta.url), "utf8");
  assert.ok(src.includes('const salvageKey = key("salvage");'), "salvage key not resolved once");
  assert.ok(src.includes("{!pad && <kbd>{salvageKey}</kbd>}"), "salvage does not read salvageKey");
  assert.equal(src.split('{key("salvage")}').length - 1, 0, "salvage key still built in JSX");
});

test("chest panel resolves bag count once", () => {
  // Bag empty note walked bag.length inline in JSX beside resolved
  // stockCount; resolve bagCount once.
  const src = readFileSync(new URL("./Homestead.tsx", import.meta.url), "utf8");
  assert.ok(src.includes("const bagCount = bag.length;"), "bag count not resolved once");
  assert.ok(src.includes("{bagCount === 0 && <p>No storable items.</p>}"), "bag empty note does not read bagCount");
  assert.equal(src.split("{bag.length").length - 1, 0, "bag length still walked in JSX");
});
