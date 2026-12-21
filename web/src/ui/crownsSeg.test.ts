import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";

// Crown balances showed as a coin icon plus a bare number in the HUD,
// bag and shop, so they announced as just the number. App.tsx is JSX,
// so pin the labels in source.
test("crown balances announce as crowns, not a bare number", () => {
  const src = readFileSync(new URL("../App.tsx", import.meta.url), "utf8");
  // One shared Crowns readout computes the label once; HUD, bag and
  // shop each render it instead of copy-pasting aria-label + title
  // countLabel pairs.
  assert.equal(src.split("countLabel(n, \"crown\")").length - 1, 1, "crown label computed more than once");
  assert.equal(src.split("<Crowns n={hudCrowns}").length - 1, 1, "HUD crown readout must use Crowns");
  assert.equal(src.split("<Crowns n={crowns}").length - 1, 2, "bag and shop crown readouts must use Crowns");
  assert.ok(!src.includes("countLabel(hud.crowns, \"crown\")"), "crown readout still inlined");
});

// The bag stats line read "Crowns 1" — noun never agrees in number.
test("bag stats crowns line agrees in number", () => {
  const src = readFileSync(new URL("../App.tsx", import.meta.url), "utf8");
  assert.doesNotMatch(src, /<span>Crowns \{hud\.crowns\}<\/span>/, "bag stats still read Crowns N");
  assert.ok(src.includes('const crownsStat = countLabel(crowns, "Crown");'), "crowns stat not resolved once");
  assert.ok(src.includes("<span>{crownsStat}</span>"), "crowns line does not read crownsStat");
});

test("bag stats unarmed damage derives from wpn_fists, not a copied 4", () => {
  const app = readFileSync(new URL("../App.tsx", import.meta.url), "utf8");
  assert.ok(!app.includes("main?.dmg ?? 4"), "unarmed damage copied as literal 4");
  assert.ok(app.includes("main?.dmg ?? ITEMS.wpn_fists.damage"), "unarmed damage does not read wpn_fists");
});

// Crowns built its big class inline in JSX while the label was
// resolved once; resolve the crown class once.
test("crowns resolves big class once", () => {
  const src = readFileSync(new URL("../App.tsx", import.meta.url), "utf8");
  const crowns = src.slice(src.indexOf("function Crowns"), src.indexOf("export function Play"));
  assert.ok(crowns.includes('const crownClass = ["vm-crowns", big && "big"].filter(Boolean).join(" ");'), "crown class not resolved once");
  assert.ok(crowns.includes('<span className={crownClass} role="img"'), "crown readout does not read crownClass");
  assert.equal(crowns.split('vm-crowns${big').length - 1, 0, "big still branched in crown class");
});
