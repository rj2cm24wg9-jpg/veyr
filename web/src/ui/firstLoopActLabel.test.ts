import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { firstLoopActLabel } from "./firstLoopActLabel.ts";

// The action button printed "Open crafting", "Put it on" or "Equip it"
// and never said which piece. The name and the tooltip say the action,
// and the item when the card or the bag already knows it.

test("craft names the item a make step is for", () => {
  assert.equal(
    firstLoopActLabel({ act: "craft", title: "Make a Stone Knife", wear: "Leather Cap", equip: "Stone Knife" }),
    "Open crafting to make a Stone Knife",
  );
  assert.equal(firstLoopActLabel({ act: "craft", title: "Make a Stone Pick" }), "Open crafting to make a Stone Pick");
  assert.equal(firstLoopActLabel({ act: "craft", title: "Make a Copper Sword" }), "Open crafting to make a Copper Sword");
  assert.equal(firstLoopActLabel({ act: "craft", title: "Make a Leather Cap" }), "Open crafting to make a Leather Cap");
  assert.equal(firstLoopActLabel({ act: "craft", title: "  Make a Stone Knife  " }), "Open crafting to make a Stone Knife");
  assert.equal(firstLoopActLabel({ act: "craft", title: "Make a  Leather Cap" }), "Open crafting to make a Leather Cap");
});

test("craft with no made item still names the action", () => {
  assert.equal(firstLoopActLabel({ act: "craft", title: "" }), "Open crafting");
  assert.equal(firstLoopActLabel({ act: "craft", title: "Gather flint" }), "Open crafting");
  assert.equal(firstLoopActLabel({ act: "craft", title: "Make a" }), "Open crafting");
  assert.equal(firstLoopActLabel({ act: "craft", title: "Make a   " }), "Open crafting");
  assert.equal(firstLoopActLabel({ act: "craft", title: "Put on your armour", wear: "Leather Cap" }), "Open crafting");
});

test("wear and equip name the piece in the bag, or the action when it is not known", () => {
  assert.equal(firstLoopActLabel({ act: "wear", title: "Put on your armour", wear: "Leather Cap", equip: "Stone Knife" }), "Put on Leather Cap");
  assert.equal(firstLoopActLabel({ act: "wear", title: "Put on your armour", wear: " Iron Helm " }), "Put on Iron Helm");
  assert.equal(firstLoopActLabel({ act: "wear", title: "Put on your armour" }), "Put it on");
  assert.equal(firstLoopActLabel({ act: "wear", title: "Put on your armour", wear: "   ", equip: "Stone Knife" }), "Put it on");
  assert.equal(firstLoopActLabel({ act: "wear", title: "Put on your armour", wear: null }), "Put it on");
  assert.equal(firstLoopActLabel({ act: "equip", title: "Equip your weapon", equip: "Stone Knife", wear: "Leather Cap" }), "Equip Stone Knife");
  assert.equal(firstLoopActLabel({ act: "equip", title: "Equip your weapon", equip: " Copper Sword " }), "Equip Copper Sword");
  assert.equal(firstLoopActLabel({ act: "equip", title: "Equip your weapon" }), "Equip it");
  assert.equal(firstLoopActLabel({ act: "equip", title: "Equip your weapon", equip: "", wear: "Leather Cap" }), "Equip it");
  assert.equal(firstLoopActLabel({ act: "equip", title: "Equip your weapon", equip: null }), "Equip it");
});

test("the action button shares one name for the tooltip and the accessible name", () => {
  const src = readFileSync(new URL("./FirstLoop.tsx", import.meta.url), "utf8");
  assert.ok(src.includes('import { firstLoopActLabel } from "./firstLoopActLabel";'), "button does not use the action label");
  assert.ok(
    src.includes("const actLabel = card.act ? firstLoopActLabel({ act: card.act, title: card.title, wear: spare?.name, equip: blade?.name }) : \"\";"),
    "action label is not computed once from the step and the bag piece",
  );
  assert.equal(src.split("firstLoopActLabel(").length - 1, 1, "action label computed more than once");
  assert.ok(
    src.includes('className="vm-loop-act" aria-label={actLabel} title={actLabel} onClick={() => (card.act === "craft" ? onCraft() : card.act === "wear" ? spare && api.equip(spare.uid) : blade && api.equip(blade.uid))}'),
    "action button lost its class, handler, or shared name",
  );
  assert.ok(
    src.includes('{card.act === "craft" ? "Open crafting" : card.act === "wear" ? "Put it on" : "Equip it"}'),
    "visible action words changed",
  );
  assert.equal(src.includes('className="vm-loop-act" onClick='), false, "action button is still unnamed");
  assert.ok(src.includes('role="img" aria-label={firstLoopNeedLabel(n)}'), "need chip label changed");
  assert.ok(
    src.includes('className="vm-tracker-head" aria-expanded={open} aria-label={`${card.title}. ${done ? "Complete" : `Step ${card.step} of ${card.of}`}. ${open ? "Hide" : "Show"} the details`}'),
    "tracker head label changed",
  );
});
