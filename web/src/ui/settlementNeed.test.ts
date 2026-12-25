import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { SETTLEMENT_NEED_MARK, settlementNeedMet, settlementNeedShown, settlementNeedText } from "./settlementNeed.ts";

// Next-tier needs were "label have/need" with a green is-met class and
// nothing else. A surplus was already capped (12 held against 10 reads
// 10/10). The mark has to sit on that same capped count.

test("the shown count is have capped at the requirement", () => {
  assert.equal(settlementNeedShown(0, 1), 0);
  assert.equal(settlementNeedShown(1, 1), 1);
  assert.equal(settlementNeedShown(3, 4), 3);
  assert.equal(settlementNeedShown(4, 4), 4);
  assert.equal(settlementNeedShown(6, 4), 4);
  assert.equal(settlementNeedShown(9, 10), 9);
  assert.equal(settlementNeedShown(14, 10), 10);
  assert.equal(settlementNeedShown(0, 4), 0);
});

test("a need is met only when the capped count reaches the requirement", () => {
  assert.equal(SETTLEMENT_NEED_MARK, "✓");
  assert.equal(settlementNeedMet(0, 1), false);
  assert.equal(settlementNeedMet(1, 1), true);
  assert.equal(settlementNeedMet(3, 4), false);
  assert.equal(settlementNeedMet(4, 4), true);
  assert.equal(settlementNeedMet(6, 4), true);
  assert.equal(settlementNeedMet(9, 10), false);
  assert.equal(settlementNeedMet(10, 10), true);
  assert.equal(settlementNeedMet(14, 10), true);
  // One short of a requirement stays unmet even if have is otherwise large.
  assert.equal(settlementNeedMet(3, 4), settlementNeedShown(3, 4) >= 4);
  assert.equal(settlementNeedMet(6, 4), settlementNeedShown(6, 4) >= 4);
});

test("met text leads with a check and unmet text stays the plain fraction", () => {
  assert.equal(settlementNeedText("Bedroll", 0, 1), "Bedroll 0/1");
  assert.equal(settlementNeedText("Bedroll", 1, 1), "✓ Bedroll 1/1");
  assert.equal(settlementNeedText("Campfire", 0, 1), "Campfire 0/1");
  assert.equal(settlementNeedText("Campfire", 2, 1), "✓ Campfire 1/1");
  assert.equal(settlementNeedText("Beds", 3, 4), "Beds 3/4");
  assert.equal(settlementNeedText("Beds", 4, 4), "✓ Beds 4/4");
  assert.equal(settlementNeedText("Beds", 6, 4), "✓ Beds 4/4");
  assert.equal(settlementNeedText("Well", 0, 1), "Well 0/1");
  assert.equal(settlementNeedText("Well", 1, 1), "✓ Well 1/1");
  assert.equal(settlementNeedText("Palisade", 0, 4), "Palisade 0/4");
  assert.equal(settlementNeedText("Palisade", 4, 4), "✓ Palisade 4/4");
  assert.equal(settlementNeedText("Food in store", 9, 10), "Food in store 9/10");
  assert.equal(settlementNeedText("Food in store", 10, 10), "✓ Food in store 10/10");
  assert.equal(settlementNeedText("Food in store", 14, 10), "✓ Food in store 10/10");
  assert.equal(settlementNeedText("Well", 0, 1).includes(SETTLEMENT_NEED_MARK), false);
  assert.equal(settlementNeedText("Well", 1, 1).startsWith(`${SETTLEMENT_NEED_MARK} `), true);
});

test("the settlement line uses the helper for the class and the text", () => {
  const src = readFileSync(new URL("./Homestead.tsx", import.meta.url), "utf8");
  assert.ok(src.includes('import { settlementNeedMet, settlementNeedText } from "./settlementNeed";'), "panel does not use the need helper");
  assert.ok(
    src.includes('className={settlementNeedMet(n.have, n.need) ? "is-met" : ""}>{settlementNeedText(n.label, n.have, n.need)}'),
    "met class or visible text is not the helper",
  );
  assert.equal(src.split("n.have >= n.need").length - 1, 0, "met is still an inline compare");
  assert.equal(src.split("Math.min(n.have, n.need)").length - 1, 0, "the fraction is still capped inline");
  assert.ok(src.includes('<div className="vm-settlement" role="img" aria-label={settlementLabel'), "settlement label lost its role");
  assert.ok(src.includes("settlementLabel(settlement.name, next?.name ?? null, next?.needs ?? [])"), "settlement label does not read the shared consts");
});
