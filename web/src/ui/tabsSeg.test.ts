import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";

// App.tsx is JSX, so node cannot import it; pin the tab bars in source.
// Journal and shop tabs showed the open tab only by class, unlike the bag
// pack tabs beside them which announce aria-pressed.
test("journal tabs announce the open tab", () => {
  const app = readFileSync(new URL("../App.tsx", import.meta.url), "utf8");
  for (const tab of ["quests", "marks", "places", "beasts", "bounties", "disciplines", "talents", "deeds"]) {
    assert.ok(app.includes(`aria-pressed={tab === "${tab}"}`), `journal ${tab} tab does not announce selection`);
  }
  assert.ok(app.includes('aria-label="Journal sections"'), "journal tab group unlabelled");
});

test("shop tabs announce the open tab", () => {
  const app = readFileSync(new URL("../App.tsx", import.meta.url), "utf8");
  for (const tab of ["buy", "sell"]) {
    assert.ok(app.includes(`aria-pressed={tab === "${tab}"}`), `shop ${tab} tab does not announce selection`);
  }
  assert.ok(app.includes('aria-label="Buy or sell"'), "shop tab group unlabelled");
});
