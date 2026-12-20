import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";

// icons.tsx is JSX, so node cannot import it; pin the family coverage in source.
// Every weapon family in data/items.ts needs its own drawn case in generic(),
// or it silently falls through to the sword art (bows and staves did).
test("every weapon family has its own item-icon case, not the sword fallback", () => {
  const src = readFileSync(new URL("./icons.tsx", import.meta.url), "utf8");
  for (const family of ["axe", "mace", "spear", "dagger", "pick", "bow", "staff"]) {
    assert.match(src, new RegExp(`case "${family}":`), `missing icon case for ${family}`);
  }
});
