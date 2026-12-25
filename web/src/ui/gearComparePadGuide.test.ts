import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { gearComparePadGuide } from "./gearComparePadGuide.ts";

// The comparison is text, not a control. The bag menu's X presses the primary
// detail action, and for a weapon or armour piece that action is Equip. A on
// the highlighted piece moves onto that button. A shop row has Buy, and X
// does not press it. The bottom-of-screen hint already says "Use, equip or
// craft" for X; this line says which of those this comparison is.

const BAG = "Press X to equip. Press A on this piece to move to Equip.";
const SHOP = "This line only compares. No controller button equips it here.";

test("a backpack comparison says X equips and A moves to Equip", () => {
  assert.equal(gearComparePadGuide("xbox", false), BAG);
});

test("a shop comparison does not invent an equip button", () => {
  assert.equal(gearComparePadGuide("xbox", true), SHOP);
  for (const said of ["Press A", "Press X", "Press B", "Press Y", "LB", "RB", "LT", "RT"]) {
    assert.equal(SHOP.includes(said), false, said);
  }
});

test("phone, computer and an unchosen platform add no controller line", () => {
  for (const platform of ["mobile", "desktop", null] as const) {
    assert.equal(gearComparePadGuide(platform, false), "");
    assert.equal(gearComparePadGuide(platform, true), "");
  }
});

test("the backpack line names only A and X, which the bag menu actually uses", () => {
  for (const said of ["Press B", "Press Y", "LB", "RB", "LT", "RT", "View", "Menu"]) {
    assert.equal(BAG.includes(said), false, said);
  }
  const menu = readFileSync(new URL("../input/padMenu.ts", import.meta.url), "utf8");
  assert.ok(menu.includes("if (b === 0) this.confirm(root);"), "A is not confirm");
  assert.ok(
    menu.includes('at.matches(".vm-item, .vm-craft-pick") && at.getAttribute("aria-pressed") === "true"'),
    "A on a highlighted piece no longer moves into its detail",
  );
  assert.ok(menu.includes('act.find((b) => b.matches(".primary"))'), "A no longer prefers the primary detail button");
  assert.ok(
    menu.includes('else if (b === 2) root.querySelector<HTMLElement>("[data-pad-x], .vm-detail-actions .primary:not(:disabled), .vm-craft-go:not(:disabled)")?.click();'),
    "X no longer presses the primary detail action",
  );
  const app = readFileSync(new URL("../App.tsx", import.meta.url), "utf8");
  assert.ok(app.includes('className="vm-mbtn primary small" aria-label={`Equip ${selected.name}`}'), "Equip is no longer the primary detail action");
  assert.ok(app.includes("<GearCompare id={it.id} held={carried} tier />"), "shop comparison no longer passes tier");
});

test("the comparison shows the guide once and does not copy it into the verdict", () => {
  const src = readFileSync(new URL("./GearCompare.tsx", import.meta.url), "utf8");
  assert.equal(src.split("gearComparePadGuide(").length - 1, 1, "guide computed more than once");
  assert.ok(src.includes("gearComparePadGuide(usePlatform(), tier)"), "guide does not follow platform and the shop tier flag");
  assert.equal(src.split("{guide &&").length - 1, 1, "guide rendered more than once");
  assert.equal(src.includes(BAG), false, "equip sentence was copied into the component");
  assert.equal(src.includes(SHOP), false, "shop sentence was copied into the component");
  assert.ok(
    src.includes('<span className="vm-gear-compare" style={{ display: "block", color: TONE[c.tone] }} role="img" aria-label={label} title={label}>'),
    "comparison line changed",
  );
  assert.ok(src.includes('{tier && `Tier ${ITEMS[id].tier} · `}<span aria-hidden>{MARK[c.tone]} </span>{c.text}'), "visible tier, arrow or text changed");
});
