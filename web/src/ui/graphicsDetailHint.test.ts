import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { GRAPHICS_DETAIL_PAD_HINT, graphicsDetailPadHint } from "./graphicsDetailHint.ts";

// Fine-tune is a stack of buttons. On a television the only way through
// them is the menu controller: left stick or D-pad, A to click, right
// stick to scroll, B to leave. The line may name only those.

test("an Xbox player gets one line for the fine-tune controls", () => {
  assert.equal(graphicsDetailPadHint("xbox"), GRAPHICS_DETAIL_PAD_HINT);
  assert.equal(
    GRAPHICS_DETAIL_PAD_HINT,
    "Move with the left stick or D-pad. A picks the highlighted setting. Right stick scrolls. B goes back.",
  );
});

test("a phone or a computer gets no controller line", () => {
  assert.equal(graphicsDetailPadHint("desktop"), "");
  assert.equal(graphicsDetailPadHint("mobile"), "");
  assert.equal(graphicsDetailPadHint(null), "");
  assert.equal(graphicsDetailPadHint(undefined), "");
  assert.equal(graphicsDetailPadHint(""), "");
  assert.equal(graphicsDetailPadHint("Xbox"), "");
});

test("the line names only controls the menu actually uses", () => {
  const menu = readFileSync(new URL("../input/padMenu.ts", import.meta.url), "utf8");
  const hint = graphicsDetailPadHint("xbox");
  // left stick or D-pad moves the highlight; A clicks it
  assert.match(menu, /d\.has\(12\) \? "up" : d\.has\(13\) \? "down" : d\.has\(14\) \? "left" : d\.has\(15\) \? "right"/);
  assert.match(menu, /Math\.abs\(f\.lx\) > Math\.abs\(f\.ly\) \? \(f\.lx > 0 \? "right" : "left"\) : f\.ly > 0 \? "down" : "up"/);
  assert.match(menu, /if \(b === 0\) this\.confirm\(root\)/);
  assert.match(menu, /at\.click\(\)/);
  // right stick scrolls; B leaves the screen
  assert.match(menu, /if \(f\.ry\)/);
  assert.match(menu, /list\.scrollTop \+= f\.ry/);
  assert.match(menu, /else if \(b === 1\) this\.back\(root\)/);
  assert.match(hint, /left stick or D-pad/);
  assert.match(hint, /A picks/);
  assert.match(hint, /Right stick scrolls/);
  assert.match(hint, /B goes back/);
  // bumpers, triggers and the other face buttons do nothing on this screen
  assert.doesNotMatch(hint, /\b(X|Y|LB|RB|LT|RT|View|Menu)\b/);
});

test("fine-tune shows that line once, and only on Xbox", () => {
  const src = readFileSync(new URL("./GraphicsDetail.tsx", import.meta.url), "utf8");
  assert.ok(src.includes('import { graphicsDetailPadHint } from "./graphicsDetailHint"'), "fine-tune does not use the hint helper");
  assert.equal(src.split("graphicsDetailPadHint(").length - 1, 1, "hint computed more or less than once");
  assert.ok(src.includes("const padHint = graphicsDetailPadHint(usePlatform());"), "hint is not taken from the platform");
  assert.ok(src.includes("{padHint && <p>{padHint}</p>}"), "hint is not one conditional line");
  assert.equal(src.split(GRAPHICS_DETAIL_PAD_HINT).length - 1, 0, "hint text is copied into the component");
});
