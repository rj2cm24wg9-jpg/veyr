import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";

// Talk trade buttons disable when the give side is short (tr.ok), but
// the label still promised the trade with no reason.
// App.tsx is JSX, so pin the label in source.
test("trade button announces materials short when disabled", () => {
  const src = readFileSync(new URL("../App.tsx", import.meta.url), "utf8");
  assert.ok(
    src.includes('const tradeLabel = `${label}${ok ? "" : ", not enough materials"}`;') && src.includes("aria-label={tradeLabel}"),
    "trade label does not announce materials short",
  );
});

// The shop Trade button was bare "Trade"; the shopkeeper's name sits in the
// talk header, so tabbing to the button never said who you'd trade with.
test("shop trade button names the shopkeeper", () => {
  const src = readFileSync(new URL("../App.tsx", import.meta.url), "utf8");
  assert.ok(
    src.includes('const shopTradeLabel = name ? `Trade with ${name}` : "Trade";') && src.includes("aria-label={shopTradeLabel}"),
    "shop trade label does not name the shopkeeper",
  );
});

// Talk walked t.name five times, t.text four and t.trades twice per
// render; one destructure resolves them.
test("talk resolves talk fields once", () => {
  const src = readFileSync(new URL("../App.tsx", import.meta.url), "utf8");
  assert.equal(src.split("t.trades").length - 1, 0, "talk still walks t.trades");
  assert.equal(src.split("t.shop").length - 1, 0, "talk still walks t.shop");
  assert.equal(src.split("t.more").length - 1, 0, "talk still walks t.more");
  assert.equal(src.split("t.role").length - 1, 0, "talk still walks t.role");
  assert.ok(src.includes("const { name, role, text, shop, more, trades } = hud.talk!;"), "talk does not destructure hud.talk once");
});

// Trade rows walked tr.id/tr.ok/tr.label repeatedly per render;
// fields destructured once.
test("trade rows resolve their fields once", () => {
  const src = readFileSync(new URL("../App.tsx", import.meta.url), "utf8");
  assert.equal(src.split("tr.").length - 1, 0, "trade rows still walk tr.*");
  assert.ok(src.includes("const { id, ok, label } = tr;"), "trade rows do not destructure once");
});

// Trade rows built the accessible label inline in JSX beside the
// resolved ok/label fields; resolve it once.
test("trade rows resolve trade label once", () => {
  const src = readFileSync(new URL("../App.tsx", import.meta.url), "utf8");
  const talk = src.slice(src.indexOf("function Talk"), src.indexOf("function Reward"));
  assert.ok(talk.includes('const tradeLabel = `${label}${ok ? "" : ", not enough materials"}`;'), "trade label not resolved once");
  assert.ok(talk.includes("aria-label={tradeLabel}"), "trade aria-label does not read tradeLabel");
});
