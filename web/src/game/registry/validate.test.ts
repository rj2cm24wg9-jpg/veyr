import assert from "node:assert/strict";
import { test } from "node:test";
import { validateRegistry, type Registry } from "./validate.ts";
import { webRegistry } from "./web-data.ts";

const material = (id: string) => ({ id, tier: 0, moveset: "", family: "", slot: "none" });
const pick = { id: "pick", tier: 2, moveset: "pick", family: "pick", slot: "main" };
const recipe = (id: string, out: string, ...inputs: string[]) =>
  ({ id, out, station: "bench", inputs: inputs.map((id) => ({ id })) });
const fixture = (data: Partial<Registry>) => validateRegistry({
  items: [], recipes: [], stations: ["bench"], sources: [], ...data,
});

test("rejects duplicate stable IDs before map construction", () => {
  assert.deepEqual(fixture({
    items: [material("ore"), material("ore")],
    recipes: [recipe("shape", "ore"), recipe("shape", "ore")],
    stations: ["bench", "bench"],
    sources: [{ id: "rock", drops: ["ore"] }, { id: "rock", drops: ["ore"] }],
  }), ["item: duplicate ID ore", "recipe: duplicate ID shape", "source: duplicate ID rock", "station: duplicate ID bench"]);
});

test("rejects missing recipe materials, output and station", () => {
  assert.deepEqual(fixture({
    recipes: [{ ...recipe("shape", "out", "ore"), station: "forge" }],
  }), ["recipe shape input: unknown item ore", "recipe shape output: unknown item out", "recipe shape: unknown station forge"]);
});

test("reports a concrete recipe cycle", () => {
  assert.deepEqual(fixture({
    items: [material("ore"), material("bar")],
    recipes: [recipe("smelt", "bar", "ore"), recipe("reclaim", "ore", "bar")],
  }), ["item bar: no obtainable source", "item ore: no obtainable source", "recipe cycle: bar -> ore -> bar"]);
});

test("rejects a mining gate without a suitable equippable tool", () => {
  assert.deepEqual(fixture({
    items: [material("ore"), { ...pick, slot: "none" }],
    sources: [{ id: "starter", drops: ["pick"] }, { id: "seam", drops: ["ore"], gate: { tool: "pick", tier: 2, equipped: true } }],
  }), ["item ore: no obtainable source", "source seam: no pick at tier 2 or higher"]);
});

test("reports a circular mining gate only when there is no obtainable alternative", () => {
  const data: Registry = {
    items: [material("ore"), material("bar"), pick],
    recipes: [recipe("smelt", "bar", "ore"), recipe("forge", "pick", "bar")],
    stations: ["bench"],
    sources: [{ id: "seam", drops: ["ore"], gate: { tool: "pick", tier: 2 } }],
  };
  assert.deepEqual(validateRegistry(data), [
    "item bar: no obtainable source", "item ore: no obtainable source", "item pick: no obtainable source",
    "tool gate cycle: ore -> pick -> bar -> ore",
  ]);
  assert.deepEqual(validateRegistry({
    ...data, sources: [...data.sources, { id: "cache", drops: ["ore"] }],
  }), []);
});

test("reports an orphan and a craft that depends on it", () => {
  assert.deepEqual(fixture({
    items: [material("ore"), material("bar")], recipes: [recipe("smelt", "bar", "ore")],
  }), ["item bar: no obtainable source", "item ore: no obtainable source"]);
});

test("a virtual item is not an inventory source for a recipe", () => {
  assert.deepEqual(fixture({
    items: [material("fists"), material("bar")], recipes: [recipe("smelt", "bar", "fists")], virtualItems: ["fists"],
  }), ["item bar: no obtainable source"]);
});

test("rejects duplicate and unknown yields within a source", () => {
  assert.deepEqual(fixture({
    items: [material("ore")], sources: [{ id: "seam", drops: ["ore", "ore", "unknown"] }],
  }), ["source seam yield: unknown item unknown", "source seam: duplicate yield ore"]);
});

test("existing web registry has no invalid references, circular gates or orphaned items", () => {
  assert.deepEqual(validateRegistry(webRegistry), []);
});
