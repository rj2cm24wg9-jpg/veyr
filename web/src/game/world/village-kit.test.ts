import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { registerHooks } from "node:module";
import { test } from "node:test";
import { fileURLToPath } from "node:url";
import ts from "typescript";

// the kit imports without extensions, and props.ts uses parameter properties, which Node's own type stripping refuses
const PROPS = new URL("./props.ts", import.meta.url).href;
const hooks = registerHooks({
  resolve(specifier, context, nextResolve) {
    try {
      return nextResolve(specifier, context);
    } catch (error) {
      if (specifier.startsWith(".") && !/\.[^/]+$/.test(specifier)) return nextResolve(`${specifier}.ts`, context);
      throw error;
    }
  },
  load(url, context, nextLoad) {
    if (url !== PROPS) return nextLoad(url, context);
    const source = ts.transpileModule(readFileSync(fileURLToPath(url), "utf8"), {
      compilerOptions: { module: ts.ModuleKind.ESNext, target: ts.ScriptTarget.ES2022 },
    }).outputText;
    return { format: "module", shortCircuit: true, source };
  },
});
const { bevelledBox } = await import("./village-kit.ts");
hooks.deregister();

test("a bevelled door stands upright: its height is up, its thickness is front to back", () => {
  const g = bevelledBox(1.05, 1.95, 0.14, 0.06);
  g.computeBoundingBox();
  const { min, max } = g.boundingBox!;
  const near = (got: number, want: number, side: string) => assert.ok(Math.abs(got - want) < 0.08, `${side} ${got.toFixed(3)}, wanted about ${want}`);
  near(max.x - min.x, 1.05, "width");
  near(max.y - min.y, 1.95, "height");
  near(max.z - min.z, 0.14, "depth");
});
