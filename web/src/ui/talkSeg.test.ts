import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";

// Dialogue types out two characters at a time, so a screen reader
// only ever saw a mutating fragment of the line. The paragraph now
// carries the full line as its label and hides the typewriter span;
// the box itself is a named dialog.
// App.tsx is JSX, so pin the labels in source.
test("talk dialogue announces the full line, not the typewriter fragment", () => {
  const src = readFileSync(new URL("../App.tsx", import.meta.url), "utf8");
  assert.ok(
    src.includes('const talkLabel = name ? `Talking with ${name}` : "Conversation";') && src.includes('role="dialog" aria-label={talkLabel}'),
    "talk box is not a named dialog",
  );
  assert.ok(
    src.includes('<p role="img" aria-label={text}><span aria-hidden="true">{text.slice(0, shown)}</span></p>'),
    "dialogue paragraph label has no role, so the full line is ignored",
  );
});

test("talk resolves the line length once", () => {
  const src = readFileSync(new URL("../App.tsx", import.meta.url), "utf8");
  const talk = src.slice(src.indexOf("function Talk("), src.indexOf("function Reward("));
  assert.ok(talk.includes("const textLen = text.length;"), "line length is not resolved once");
  assert.equal(talk.split("text.length").length - 1, 1, "line length is walked more than once");
  assert.ok(talk.includes("const done = shown >= textLen;"), "done gate does not read the resolved length");
});

// Talk repeated its advance ternary in the wrap pointer handler and
// the dialog click handler; resolve it once.
test("talk resolves advance once", () => {
  const src = readFileSync(new URL("../App.tsx", import.meta.url), "utf8");
  const talk = src.slice(src.indexOf("function Talk("), src.indexOf("function Reward("));
  assert.ok(talk.includes('const advance = () => (done ? api.press("talk") : setShown(textLen));'), "advance not resolved once");
  assert.equal(talk.split('api.press("talk")').length - 1, 1, "talk press still repeated outside advance");
  assert.ok(talk.includes("onPointerDown={advance}"), "wrap handler does not read advance");
  assert.ok(talk.includes("onClick={advance}"), "dialog handler does not read advance");
});

// Talk re-derived done/more for the shop gate, trades gate and tap hint.
test("talk resolves show gates and tap hint once", () => {
  const src = readFileSync(new URL("../App.tsx", import.meta.url), "utf8");
  const talk = src.slice(src.indexOf("function Talk("), src.indexOf("function Reward("));
  assert.ok(talk.includes("const showShop = shop && done && !more;"), "shop gate not resolved once");
  assert.ok(talk.includes("const showTrades = trades.length > 0 && done;"), "trades gate not resolved once");
  assert.ok(talk.includes('const tapHint = done ? (more ? "Tap to continue" : "Tap to close") : "";'), "tap hint not resolved once");
  assert.ok(talk.includes("{showShop && ("), "shop button does not read showShop");
  assert.ok(talk.includes("{showTrades && ("), "trades do not read showTrades");
  assert.ok(talk.includes("{tapHint}"), "tap hint text does not read tapHint");
});

// Talk dialog and shop-trade buttons built their accessible labels
// inline in JSX beside the resolved name; resolve once.
test("talk resolves dialog and shop trade labels once", () => {
  const src = readFileSync(new URL("../App.tsx", import.meta.url), "utf8");
  const talk = src.slice(src.indexOf("function Talk("), src.indexOf("function Reward("));
  assert.ok(talk.includes('const talkLabel = name ? `Talking with ${name}` : "Conversation";'), "talk label not resolved once");
  assert.ok(talk.includes('role="dialog" aria-label={talkLabel}'), "talk dialog does not read talkLabel");
  assert.ok(talk.includes('const shopTradeLabel = name ? `Trade with ${name}` : "Trade";'), "shop trade label not resolved once");
  assert.ok(talk.includes("aria-label={shopTradeLabel}"), "shop trade button does not read shopTradeLabel");
  assert.ok(!talk.includes("aria-label={name ?"), "talk labels still inline");
});
