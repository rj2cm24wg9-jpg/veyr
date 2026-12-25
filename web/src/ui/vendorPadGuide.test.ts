import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { PAD_NAMES } from "../input/pad.ts";
import { vendorPadGuide } from "./vendorPadGuide.ts";

// The vendor stall never said which controller buttons move, buy, sell
// or close. It is a pad menu: the stick and D-pad move, A presses the
// highlight, LB and RB cycle the Buy and Sell tabs, and B presses Close.

const WITH_SELL = "Left stick or D-pad moves. A buys or sells what is highlighted. LB and RB switch buy and sell. B closes.";
const BUY_ONLY = "Left stick or D-pad moves. A buys what is highlighted. B closes.";

test("a controller at a vendor who buys is told how to move, buy, sell and close", () => {
  assert.equal(PAD_NAMES[0], "A");
  assert.equal(PAD_NAMES[1], "B");
  assert.equal(PAD_NAMES[4], "LB");
  assert.equal(PAD_NAMES[5], "RB");
  assert.equal(vendorPadGuide(true, true), WITH_SELL);
});

test("a stall that does not buy names buy and close, not a sell switch", () => {
  assert.equal(vendorPadGuide(true, false), BUY_ONLY);
  assert.equal(BUY_ONLY.includes("sell"), false);
  assert.equal(BUY_ONLY.includes("LB"), false);
});

test("keyboard and touch get no controller line", () => {
  assert.equal(vendorPadGuide(false, true), "");
  assert.equal(vendorPadGuide(false, false), "");
});

test("the line uses the menu buttons the stall already has, and no prices", () => {
  const menu = readFileSync(new URL("../input/padMenu.ts", import.meta.url), "utf8");
  assert.ok(menu.includes('".vm-panel-screen"'), "the stall is not a controller menu");
  assert.ok(menu.includes("d.has(12)") && menu.includes("d.has(13)") && menu.includes("d.has(14)") && menu.includes("d.has(15)"), "D-pad does not move the highlight");
  assert.ok(menu.includes("Math.hypot(f.lx, f.ly)"), "the left stick does not move the highlight");
  assert.ok(menu.includes("if (b === 0) this.confirm(root);"), "A does not press the highlight");
  assert.ok(menu.includes("else if (b === 1) this.back(root);"), "B does not go back");
  assert.ok(menu.includes('this.cycle(root, ".vm-tabs button", b === 5 ? 1 : -1)'), "LB and RB do not switch the Buy and Sell tabs");
  assert.ok(menu.includes("Close\\b"), "B no longer looks for a Close button");
  for (const line of [WITH_SELL, BUY_ONLY]) {
    assert.equal(line.includes("X"), false);
    assert.equal(line.includes("Y"), false);
    assert.equal(/\d/.test(line), false, "a price slipped into the guide");
    assert.equal(line.toLowerCase().includes("crown"), false);
  }
});

test("the stall shows the helper once, under the tabs, and buy and sell stay", () => {
  const src = readFileSync(new URL("../App.tsx", import.meta.url), "utf8");
  assert.ok(src.includes('import { vendorPadGuide } from "./ui/vendorPadGuide";'), "stall does not use the pad guide");
  assert.equal(src.split("vendorPadGuide(").length - 1, 1, "pad guide computed more than once");
  assert.ok(src.includes("const padGuide = vendorPadGuide(hud.pad, buys);"), "guide does not follow the controller and whether the vendor buys");
  const shop = src.indexOf("function Shop(");
  const tabs = src.indexOf('aria-label={buys ? "Buy or sell" : "Buy"}', shop);
  const line = src.indexOf('{padGuide ? <p className="vm-sub">{padGuide}</p> : null}', shop);
  const list = src.indexOf('<div className="vm-crafts vm-scroll">', shop);
  const next = src.indexOf("function TravelMap(", shop);
  assert.ok(shop >= 0 && tabs > shop && line > tabs && list > line && next > list, "the line is not on the stall, under the tabs and above the goods");
  assert.ok(src.includes('aria-label="Close"'), "Close lost its name, so B would not shut the stall");
  assert.ok(src.includes("onClick={() => api.buy(it.id, 1)}"), "buy no longer buys one");
  assert.ok(src.includes("onClick={() => api.sell(it.uid, 1)}"), "sell no longer sells one");
  assert.ok(src.includes("onClick={() => api.sell(it.uid, it.count)}"), "sell all no longer sells the stack");
  assert.equal(src.includes("A buys or sells what is highlighted"), false, "the sentence is copied into the stall instead of the helper");
});
