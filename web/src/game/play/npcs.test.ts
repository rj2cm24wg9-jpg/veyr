// CP-06: no two people in the world share a name.
//   node --experimental-strip-types --test src/game/play/npcs.test.ts
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { test } from "node:test";
import { npcMoveSpeed } from "./npc-movement.ts";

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

test("NPC runSpeed applies only beyond the long-distance threshold", () => {
  const npcSource = readFileSync(new URL("./npcs.ts", import.meta.url), "utf8");
  assert.ok(npcSource.includes("move = npcMoveSpeed(def, d, !!goHome)"), "Npc.update uses the tested speed selector");
  const def = { speed: 1.35, runSpeed: 3.2 };
  const oneSecondMove = (x: number, distance: number, runSpeed?: number) =>
    x + npcMoveSpeed({ speed: def.speed, runSpeed }, distance, false);

  assert.equal(npcMoveSpeed(def, 20, false), 3.2);
  assert.equal(oneSecondMove(0, 20, 3.2), 3.2, "moves 3.2 metres toward a stop 20 metres away in one second");
  assert.equal(npcMoveSpeed(def, 10, false), 1.35);
  assert.equal(oneSecondMove(10, 10, 3.2), 11.35, "uses def speed 10 metres from the stop");
  assert.equal(npcMoveSpeed({ speed: def.speed }, 20, false), 1.35);
  assert.equal(oneSecondMove(0, 20), 1.35, "never runs when runSpeed is unset");
});
