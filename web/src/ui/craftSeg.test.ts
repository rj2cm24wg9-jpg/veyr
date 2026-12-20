import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";

// Craft rows were bare "Craft" / "Upgrade to Tier 2", so tabbing the
// list never said which recipe or station, or what it costs.
// App.tsx is JSX, so pin the labels in source.
test("craft and station-upgrade buttons name recipe, station and cost", () => {
  const src = readFileSync(new URL("../App.tsx", import.meta.url), "utf8");
  assert.ok(src.includes("aria-label={`Craft ${c.name}: ${c.have}`}"), "craft label does not name recipe and cost");
  assert.ok(src.includes("aria-label={`Upgrade ${station.name} to Tier 2: ${station.cost}`}"), "upgrade label does not name station and cost");
});
