import assert from "node:assert/strict";
import { existsSync } from "node:fs";
import { test } from "node:test";
import { GFX_OPTIONS, PRESETS, QUALITIES } from "../engine/gfx.ts";
import { GROUND_FILES } from "./ground-textures.ts";

test("every level of surface detail asks only for ground pictures that ship with the game", () => {
  const levels = GFX_OPTIONS.find((o) => o.key === "surfaces")!.values.map(([v]) => Number(v));
  assert.deepEqual(levels, GROUND_FILES.map((_, i) => i));
  for (const q of QUALITIES) assert.ok(GROUND_FILES[PRESETS[q].surfaces], q);
  assert.deepEqual(GROUND_FILES[0], [], "nothing is fetched on Low");
  for (const file of GROUND_FILES.flat()) assert.ok(existsSync(new URL(`../../../public/textures/shared_ground_layers_${file}.ktx2`, import.meta.url)), file);
});
