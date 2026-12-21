import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";

// The map, homestead, talk and death panels are named dialogs, but
// the settings and pause panels were bare divs: a screen reader
// landing in them heard no dialog and no name. App.tsx is JSX, so
// pin the wiring in source.
test("settings and pause panels are named dialogs", () => {
  const src = readFileSync(new URL("../App.tsx", import.meta.url), "utf8");
  assert.ok(
    src.includes('<div className="vm-panel vm-game-menu" role="dialog" aria-modal="true" aria-label="Settings">'),
    "settings panel is not a named dialog",
  );
  assert.ok(
    src.includes('<div className="vm-panel vm-game-menu" role="dialog" aria-modal="true" aria-label="Paused">'),
    "pause panel is not a named dialog",
  );
});

// Same class: the backpack panel (whose name follows its tab) and
// the shop panel (named for the shopkeeper, like its heading).
test("backpack and shop panels are named dialogs", () => {
  const src = readFileSync(new URL("../App.tsx", import.meta.url), "utf8");
  assert.ok(src.includes('const onCraft = tab === "craft";'), "craft tab selection is not resolved once");
  assert.ok(src.includes('const onGear = tab === "gear";'), "gear tab selection is not resolved once");
  assert.ok(
    src.includes('const panelLabel = onCraft ? "Crafting" : onGear ? "Equipment" : "Backpack";') && src.includes('className="vm-panel bag vm-game-menu" role="dialog" aria-modal="true" aria-label={panelLabel}'),
    "backpack panel is not a named dialog",
  );
  assert.ok(
    src.includes('<div className="vm-panel bag" role="dialog" aria-modal="true" aria-label={name}>'),
    "shop panel is not a named dialog",
  );
});

// Same class: journal and ending panels.
test("journal and ending panels are named dialogs", () => {
  const src = readFileSync(new URL("../App.tsx", import.meta.url), "utf8");
  assert.ok(
    src.includes('<div className="vm-panel wide vm-game-menu" role="dialog" aria-modal="true" aria-label="Journal">'),
    "journal panel is not a named dialog",
  );
  assert.ok(
    src.includes('className="vm-panel ending" role="dialog" aria-modal="true" aria-label={graveKing ? "The Grave King has fallen" : "To be continued"}'),
    "ending panel is not a named dialog",
  );
});

// Same class: the creator panel, named by its heading title.
test("creator panel is a named dialog", () => {
  const src = readFileSync(new URL("../App.tsx", import.meta.url), "utf8");
  assert.ok(
    src.includes('<div className="vm-creator-panel vm-scroll" role="dialog" aria-modal="true" aria-label={title}>'),
    "creator panel is not a named dialog",
  );
});

// Settings, the map, the chest and the death screen all take focus
// when they open; the backpack, shop and journal did not, so keyboard
// focus stayed on the HUD behind the modal. Their Close buttons take
// focus like the settings Back button.
test("backpack, shop and journal close buttons take focus on open", () => {
  const src = readFileSync(new URL("../App.tsx", import.meta.url), "utf8");
  const focused = src.match(/ref=\{closeRef\} className="vm-icon" onClick=\{\(\) => api\.press\("close"\)\} aria-label="Close"/g) ?? [];
  assert.equal(focused.length, 3, "backpack/shop/journal Close buttons do not all take focus");
});

// Same class: pause, ending and reward are modal panels whose
// primary action never took focus, unlike Wake on the death screen.
test("pause, ending and reward primary buttons take focus on open", () => {
  const src = readFileSync(new URL("../App.tsx", import.meta.url), "utf8");
  assert.ok(src.includes('ref={resumeRef} className="vm-mbtn primary" onClick={() => api.press("resume")}'), "resume button does not take focus");
  for (const action of ["endClose", "rewardClose"]) {
    assert.ok(src.includes(`ref={primaryRef} className="vm-mbtn primary" onClick={() => api.press("${action}")}`), `${action} button does not take focus`);
  }
});

// The first-play hint overlay covers the screen until tapped (or 12 s
// pass) but was a bare div, so landing in it announced no dialog and
// no name. Not aria-modal: it takes no focus and dismisses itself.
test("first-play hint overlay is a named dialog", () => {
  const src = readFileSync(new URL("../App.tsx", import.meta.url), "utf8");
  assert.ok(
    src.includes('<div className="vm-hint-overlay" role="dialog" aria-label="How to play" onPointerDown={closeHint}>'),
    "hint overlay is not a named dialog",
  );
});

// The map and chest hand focus back to whatever opened them; the
// backpack, shop and journal took focus on open but dropped it on
// the document body when they closed. All three use the shared
// panel-focus hook now, and the map's inline copy is deduped onto it.
test("backpack, shop, journal and map restore focus on close", () => {
  const src = readFileSync(new URL("../App.tsx", import.meta.url), "utf8");
  assert.ok(src.includes('import { usePanelFocus } from "./ui/usePanelFocus";'), "panel-focus hook not imported");
  const hooks = src.match(/const closeRef = usePanelFocus<HTMLButtonElement>\(\);/g) ?? [];
  assert.equal(hooks.length, 3, "backpack/shop/journal do not all use the panel-focus hook");
  assert.ok(src.includes("const close = usePanelFocus<HTMLButtonElement>();"), "map does not use the shared hook");
  assert.ok(!src.includes("const opener = document.activeElement;"), "map still carries its inline focus copy");
});

// Same restore class: settings, reward, ending and the death screen
// took focus on open but dropped it on close. Their primary buttons
// use the shared panel-focus hook (Wake included, replacing its
// hand-rolled focus effect).
test("settings, reward, ending and death restore focus on close", () => {
  const src = readFileSync(new URL("../App.tsx", import.meta.url), "utf8");
  assert.ok(
    src.includes('<button ref={backRef} className="vm-icon" onClick={back} aria-label="Back">'),
    "settings Back button does not use the panel-focus hook",
  );
  const primaries = src.match(/const primaryRef = usePanelFocus<HTMLButtonElement>\(\);/g) ?? [];
  assert.equal(primaries.length, 2, "reward/ending do not both use the panel-focus hook");
  assert.ok(src.includes("const wakeRef = usePanelFocus<HTMLButtonElement>();"), "Wake does not use the panel-focus hook");
  assert.ok(!src.includes("wakeRef.current?.focus"), "death screen still carries its hand-rolled focus effect");
});

// Same restore class, last panel: pause was inline JSX in Play, so
// no hook could run only while it was open; Resume took focus via
// autoFocus and closing dropped it on the body. Pause is its own
// component now, mounting on open, and Resume uses the shared hook.
test("pause restores focus on close", () => {
  const src = readFileSync(new URL("../App.tsx", import.meta.url), "utf8");
  assert.ok(src.includes('{mode === "pause" && <PausePanel api={api} hud={hud} />}'), "pause is not its own component");
  assert.ok(src.includes("function PausePanel({ api, hud }: { api: GameApi; hud: Hud })"), "PausePanel component missing");
  assert.ok(
    src.includes('<button ref={resumeRef} className="vm-mbtn primary" onClick={() => api.press("resume")}>'),
    "Resume does not use the panel-focus hook",
  );
});

// Ending compared hud.ending four times per render (dialog label,
// wordmark, body copy, closing line) and walked hud.stats five times.
test("ending resolves graveKing and stats once", () => {
  const src = readFileSync(new URL("../App.tsx", import.meta.url), "utf8");
  assert.ok(src.includes('const graveKing = hud.ending === "graveking";'), "graveKing not resolved once");
  assert.ok(src.includes("const stats = hud.stats;"), "stats not resolved once");
  assert.equal(src.split("hud.ending").length - 1, 1, "hud.ending still compared more than once");
  assert.equal(src.split("hud.stats").length - 1, 1, "hud.stats still walked");
});

// Both focus traps (travel map, chest panel) walked event.shiftKey
// twice and event.target inline per Tab press; resolve once.
test("focus traps resolve shift and target once", () => {
  const app = readFileSync(new URL("../App.tsx", import.meta.url), "utf8");
  const travel = app.slice(app.indexOf("function TravelMap"), app.indexOf("function Journal"));
  assert.ok(travel.includes("const { shiftKey: shift, target } = event;"), "travel trap fields not resolved once");
  assert.equal(travel.split("event.shiftKey").length - 1, 0, "event.shiftKey still walked in travel trap");
  assert.equal(travel.split("event.target").length - 1, 0, "event.target still walked in travel trap");
  const home = readFileSync(new URL("./Homestead.tsx", import.meta.url), "utf8");
  const chest = home.slice(home.indexOf("function ChestPanel"));
  assert.ok(chest.includes("const { shiftKey: shift, target, currentTarget } = event;"), "chest trap fields not resolved once");
  assert.equal(chest.split("event.shiftKey").length - 1, 0, "event.shiftKey still walked in chest trap");
  assert.equal(chest.split("event.target").length - 1, 0, "event.target still walked in chest trap");
  assert.equal(chest.split("event.currentTarget").length - 1, 0, "event.currentTarget still walked in chest trap");
});

// Bag panel built its dialog title inline in JSX beside the resolved
// onCraft/onGear tab gates; resolve once.
test("bag panel resolves dialog title once", () => {
  const src = readFileSync(new URL("../App.tsx", import.meta.url), "utf8");
  assert.ok(src.includes('const panelLabel = onCraft ? "Crafting" : onGear ? "Equipment" : "Backpack";'), "panel label not resolved once");
  assert.ok(src.includes('className="vm-panel bag vm-game-menu" role="dialog" aria-modal="true" aria-label={panelLabel}'), "bag panel does not read panelLabel");
  assert.ok(!src.includes("aria-label={onCraft ?"), "panel title still inline");
});
