// CP-06: no two people in the world share a name.
//   node --experimental-strip-types --test src/game/play/npcs.test.ts
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { test } from "node:test";

// read as text: the NPC tables sit beside rendering code that does not load outside a browser
const FILES = ["./npcs.ts", "../world/zones/kingdom_npcs.ts", "../world/zones/mire_npcs.ts", "../world/zones/waste.ts"];

test("no NPC name repeats across the NPC tables", () => {
  const seen = new Map<string, string>();
  let n = 0;
  for (const f of FILES) {
    const src = readFileSync(new URL(f, import.meta.url), "utf8");
    for (const m of src.matchAll(/\bid: "([a-z0-9_]+)", name: "([^"]+)", role:/g)) {
      n++;
      if (/ guard$/i.test(m[2])) continue; // unnamed sentries
      const key = m[2].toLowerCase().replace(/^(old|sister|brother|father|captain) /, "");
      assert.equal(seen.get(key), undefined, `${m[2]} (${m[1]} in ${f}) shares a name with ${seen.get(key)}`);
      seen.set(key, `${m[1]} in ${f}`);
    }
  }
  assert.ok(n >= 20, `found the NPC tables (${n} people)`);
});
