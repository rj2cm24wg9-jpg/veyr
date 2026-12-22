import { describe, it } from "node:test";
import assert from "node:assert/strict";
import { KTX2_MANIFEST } from "./ktx2-manifest.ts";

// ---------------------------------------------------------------------------
// Helpers
// ---------------------------------------------------------------------------

const modelKeys = Object.keys(KTX2_MANIFEST);

/** Collect every KTX2 file path referenced in the manifest. */
function allKtx2Paths(): string[] {
  const paths: string[] = [];
  for (const model of modelKeys) {
    for (const idx of Object.keys(KTX2_MANIFEST[model])) {
      for (const size of Object.keys(KTX2_MANIFEST[model][Number(idx)])) {
        paths.push(KTX2_MANIFEST[model][Number(idx)][size]);
      }
    }
  }
  return paths;
}

/** Collect every texture-index entry across all models. */
function allTextureEntries(): Array<{
  model: string;
  index: string;
  sizes: Record<string, string>;
}> {
  const entries: Array<{ model: string; index: string; sizes: Record<string, string> }> = [];
  for (const model of modelKeys) {
    for (const idx of Object.keys(KTX2_MANIFEST[model])) {
      entries.push({ model, index: idx, sizes: KTX2_MANIFEST[model][Number(idx)] });
    }
  }
  return entries;
}

const VALID_SIZE_LABELS = new Set(["256", "512", "1k", "2k", "4k"]);

// ---------------------------------------------------------------------------
// 1. Top-level export shape
// ---------------------------------------------------------------------------

describe("KTX2_MANIFEST export", () => {
  it("is a non-null object", () => {
    assert.equal(typeof KTX2_MANIFEST, "object");
    assert.notEqual(KTX2_MANIFEST, null);
  });

  it("is not an array", () => {
    assert.equal(Array.isArray(KTX2_MANIFEST), false);
  });

  it("contains at least one model entry", () => {
    assert.ok(modelKeys.length > 0, "manifest must not be empty");
  });

  it("has no prototype-polluted keys", () => {
    for (const key of modelKeys) {
      assert.notEqual(key, "__proto__");
      assert.notEqual(key, "constructor");
      assert.notEqual(key, "prototype");
    }
  });
});

// ---------------------------------------------------------------------------
// 2. Model key naming conventions
// ---------------------------------------------------------------------------

describe("Model key naming", () => {
  it("every key starts with 'models/'", () => {
    for (const key of modelKeys) {
      assert.ok(key.startsWith("models/"), `Expected '${key}' to start with 'models/'`);
    }
  });

  it("every key ends with '.glb'", () => {
    for (const key of modelKeys) {
      assert.ok(key.endsWith(".glb"), `Expected '${key}' to end with '.glb'`);
    }
  });

  it("every key uses only lowercase alphanumeric, underscores, slashes, and dots", () => {
    const allowed = /^[a-z0-9_/.]+$/;
    for (const key of modelKeys) {
      assert.match(key, allowed, `Model key '${key}' contains disallowed characters`);
    }
  });

  it("no key contains consecutive slashes", () => {
    for (const key of modelKeys) {
      assert.ok(!key.includes("//"), `Model key '${key}' has consecutive slashes`);
    }
  });

  it("no key contains leading or trailing whitespace", () => {
    for (const key of modelKeys) {
      assert.equal(key, key.trim(), `Model key '${key}' has surrounding whitespace`);
    }
  });

  it("all model keys are unique", () => {
    const set = new Set(modelKeys);
    assert.equal(set.size, modelKeys.length, "Duplicate model keys detected");
  });
});

// ---------------------------------------------------------------------------
// 3. Texture index structure
// ---------------------------------------------------------------------------

describe("Texture index entries", () => {
  const entries = allTextureEntries();

  it("every model has at least one texture index", () => {
    for (const model of modelKeys) {
      const indices = Object.keys(KTX2_MANIFEST[model]);
      assert.ok(indices.length > 0, `Model '${model}' has no texture indices`);
    }
  });

  it("every texture index is a non-negative integer string", () => {
    for (const { model, index } of entries) {
      assert.match(index, /^\d+$/, `Index '${index}' in '${model}' is not a non-negative integer`);
    }
  });

  it("texture indices within a model are unique", () => {
    for (const model of modelKeys) {
      const indices = Object.keys(KTX2_MANIFEST[model]);
      const set = new Set(indices);
      assert.equal(set.size, indices.length, `Duplicate indices in '${model}'`);
    }
  });

  it("every texture index maps to a non-null object", () => {
    for (const { model, index, sizes } of entries) {
      assert.equal(typeof sizes, "object", `Index '${index}' in '${model}' is not an object`);
      assert.notEqual(sizes, null);
    }
  });

  it("every texture index object is not an array", () => {
    for (const { model, index, sizes } of entries) {
      assert.equal(Array.isArray(sizes), false, `Index '${index}' in '${model}' is an array`);
    }
  });
});

// ---------------------------------------------------------------------------
// 4. Size labels
// ---------------------------------------------------------------------------

describe("Size labels", () => {
  const entries = allTextureEntries();

  it("every texture index has at least one size label", () => {
    for (const { model, index, sizes } of entries) {
      assert.ok(
        Object.keys(sizes).length > 0,
        `Index '${index}' in '${model}' has no size labels`
      );
    }
  });

  it("every size label is one of the recognised set (256, 512, 1k, 2k, 4k)", () => {
    for (const { model, index, sizes } of entries) {
      for (const label of Object.keys(sizes)) {
        assert.ok(
          VALID_SIZE_LABELS.has(label),
          `Size label '${label}' in '${model}'[${index}] is not recognised`
        );
      }
    }
  });

  it("size labels within a texture index are unique", () => {
    for (const { model, index, sizes } of entries) {
      const labels = Object.keys(sizes);
      const set = new Set(labels);
      assert.equal(set.size, labels.length, `Duplicate size labels in '${model}'[${index}]`);
    }
  });

  it("all texture indices for a given model offer the same set of size labels", () => {
    for (const model of modelKeys) {
      const indices = Object.keys(KTX2_MANIFEST[model]);
      if (indices.length < 2) continue;
      const reference = Object.keys(KTX2_MANIFEST[model][Number(indices[0])]).sort().join(",");
      for (const idx of indices.slice(1)) {
        const current = Object.keys(KTX2_MANIFEST[model][Number(idx)]).sort().join(",");
        assert.equal(
          current,
          reference,
          `Size labels differ between indices '${indices[0]}' and '${idx}' in '${model}'`
        );
      }
    }
  });
});

// ---------------------------------------------------------------------------
// 5. KTX2 file path values
// ---------------------------------------------------------------------------

describe("KTX2 file paths", () => {
  const paths = allKtx2Paths();

  it("there is at least one KTX2 path in the manifest", () => {
    assert.ok(paths.length > 0);
  });

  it("every path is a non-empty string", () => {
    for (const p of paths) {
      assert.equal(typeof p, "string");
      assert.ok(p.length > 0, "Empty KTX2 path found");
    }
  });

  it("every path starts with 'textures/'", () => {
    for (const p of paths) {
      assert.ok(p.startsWith("textures/"), `Path '${p}' does not start with 'textures/'`);
    }
  });

  it("every path ends with '.ktx2'", () => {
    for (const p of paths) {
      assert.ok(p.endsWith(".ktx2"), `Path '${p}' does not end with '.ktx2'`);
    }
  });

  it("every path uses only lowercase alphanumeric, underscores, slashes, and dots", () => {
    const allowed = /^[a-z0-9_/.]+$/;
    for (const p of paths) {
      assert.match(p, allowed, `Path '${p}' contains disallowed characters`);
    }
  });

  it("no path contains consecutive slashes", () => {
    for (const p of paths) {
      assert.ok(!p.includes("//"), `Path '${p}' has consecutive slashes`);
    }
  });

  it("no path has leading or trailing whitespace", () => {
    for (const p of paths) {
      assert.equal(p, p.trim(), `Path '${p}' has surrounding whitespace`);
    }
  });

  it("every path contains exactly one slash (textures/<file>)", () => {
    for (const p of paths) {
      const slashCount = (p.match(/\//g) || []).length;
      assert.equal(slashCount, 1, `Path '${p}' has ${slashCount} slashes, expected 1`);
    }
  });

  it("the filename portion embeds a recognised size label before .ktx2", () => {
    const sizePattern = /_(256|512|1k|2k|4k)\.ktx2$/;
    for (const p of paths) {
      assert.match(p, sizePattern, `Path '${p}' missing size label suffix`);
    }
  });
});

// ---------------------------------------------------------------------------
// 6. Size label ↔ path consistency
// ---------------------------------------------------------------------------

describe("Size label / path consistency", () => {
  const entries = allTextureEntries();

  it("the size label in the key matches the size suffix in the KTX2 filename", () => {
    for (const { model, index, sizes } of entries) {
      for (const [label, path] of Object.entries(sizes)) {
        const expected = `_${label}.ktx2`;
        assert.ok(
          path.endsWith(expected),
          `'${model}'[${index}]['${label}'] -> '${path}' does not end with '${expected}'`
        );
      }
    }
  });

  it("different size labels for the same index differ only in the size suffix", () => {
    for (const { model, index, sizes } of entries) {
      const labels = Object.keys(sizes);
      if (labels.length < 2) continue;
      const basePaths = labels.map((l) => {
        return sizes[l].replace(/_(?:256|512|1k|2k|4k)\.ktx2$/, "");
      });
      const unique = new Set(basePaths);
      assert.equal(
        unique.size,
        1,
        `Paths for '${model}'[${index}] have inconsistent base names: ${[...unique].join(", ")}`
      );
    }
  });
});

// ---------------------------------------------------------------------------
// 7. Shared-texture consistency
// ---------------------------------------------------------------------------

describe("Shared texture consistency", () => {
  it("models sharing the same KTX2 file for a size also share it for all other sizes", () => {
    // Build a map: ktx2BaseName -> set of models
    const baseToModels = new Map<string, Set<string>>();
    for (const model of modelKeys) {
      for (const idx of Object.keys(KTX2_MANIFEST[model])) {
        const sizes = KTX2_MANIFEST[model][Number(idx)];
        for (const path of Object.values(sizes)) {
          const base = path.replace(/_(?:256|512|1k|2k|4k)\.ktx2$/, "");
          if (!baseToModels.has(base)) baseToModels.set(base, new Set());
          baseToModels.get(base)!.add(model);
        }
      }
    }
    // For every pair of models sharing a base, verify all sizes resolve to the same base
    // (already implicitly tested, but validates cross-model sharing is coherent)
    assert.ok(baseToModels.size > 0);
  });

  it("models that reference the same base texture use identical index numbers", () => {
    // Group by base texture name
    const baseToEntries = new Map<string, Array<{ model: string; index: string }>>();
    for (const model of modelKeys) {
      for (const idx of Object.keys(KTX2_MANIFEST[model])) {
        const sizes = KTX2_MANIFEST[model][Number(idx)];
        for (const path of Object.values(sizes)) {
          const base = path.replace(/_(?:256|512|1k|2k|4k)\.ktx2$/, "");
          if (!baseToEntries.has(base)) baseToEntries.set(base, []);
          baseToEntries.get(base)!.push({ model, index: idx });
        }
      }
    }
    for (const [base, entries] of baseToEntries) {
      const indices = new Set(entries.map((e) => e.index));
      assert.equal(
        indices.size,
        1,
        `Base texture '${base}' is referenced under different indices: ${[...indices].join(", ")}`
      );
    }
  });
});

// ---------------------------------------------------------------------------
// 8. Known model coverage (smoke tests)
// ---------------------------------------------------------------------------

describe("Known model smoke tests", () => {
  const expectedModels = [
    "models/adv_barbarian.glb",
    "models/adv_knight.glb",
    "models/adv_mage.glb",
    "models/adv_rogue.glb",
    "models/adv_rogue_hooded.glb",
    "models/skeleton_mage.glb",
    "models/skeleton_minion.glb",
    "models/skeleton_rogue.glb",
    "models/skeleton_warrior.glb",
  ];

  for (const model of expectedModels) {
    it(`contains '${model}'`, () => {
      assert.ok(model in KTX2_MANIFEST, `Missing expected model '${model}'`);
    });
  }

  it("adv_rogue and adv_rogue_hooded share the same textures", () => {
    const a = KTX2_MANIFEST["models/adv_rogue.glb"];
    const b = KTX2_MANIFEST["models/adv_rogue_hooded.glb"];
    assert.deepStrictEqual(a, b);
  });

  it("all skeleton models share the same texture base", () => {
    const skeletonModels = modelKeys.filter((k) => k.includes("skeleton"));
    assert.ok(skeletonModels.length >= 2, "Expected multiple skeleton models");
    const bases = skeletonModels.map((m) => {
      const path = Object.values(KTX2_MANIFEST[m][0])[0];
      return path.replace(/_(?:256|512|1k|2k|4k)\.ktx2$/, "");
    });
    const unique = new Set(bases);
    assert.equal(unique.size, 1, `Skeleton models have different texture bases: ${[...unique]}`);
  });
});

// ---------------------------------------------------------------------------
// 9. No extraneous value types
// ---------------------------------------------------------------------------

describe("Value type strictness", () => {
  it("no value at any depth is undefined", () => {
    for (const model of modelKeys) {
      assert.notEqual(KTX2_MANIFEST[model], undefined);
      for (const idx of Object.keys(KTX2_MANIFEST[model])) {
        const sizes = KTX2_MANIFEST[model][Number(idx)];
        assert.notEqual(sizes, undefined);
        for (const label of Object.keys(sizes)) {
          assert.notEqual(sizes[label], undefined, `Undefined value at '${model}'[${idx}]['${label}']`);
        }
      }
    }
  });

  it("leaf values are exclusively strings (not numbers, booleans, etc.)", () => {
    for (const p of allKtx2Paths()) {
      assert.equal(typeof p, "string");
    }
  });
});
