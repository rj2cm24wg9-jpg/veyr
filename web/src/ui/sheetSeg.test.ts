import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";

const sheet = readFileSync(new URL("./Sheet.tsx", import.meta.url), "utf8");
const css = readFileSync(new URL("../styles.css", import.meta.url), "utf8");

// The design sheet exists to check a token change in one place,
// but its hand-kept lists had drifted behind styles.css: the
// --c-* role colours, --fs-vbar and the -l radii never showed.
// Every token in those families must appear on the sheet.
function list(name: string): string[] {
  const m = sheet.match(new RegExp(`const ${name} = \\[([^\\]]*)\\]`));
  assert.ok(m, `${name} list missing from Sheet`);
  return [...m[1].matchAll(/"([^"]+)"/g)].map((x) => x[1]);
}

function defined(prefix: string): string[] {
  return [...css.matchAll(new RegExp(`^\\s*--${prefix}-([a-z0-9-]+):`, "gm"))].map((x) => x[1]);
}

test("sheet lists cover every colour role, type, radius and motion token", () => {
  const colours = list("COLOURS");
  for (const role of defined("c")) assert.ok(colours.includes(`--c-${role}`), `--c-${role} missing from sheet COLOURS`);
  const type = list("TYPE");
  for (const t of defined("fs")) assert.ok(type.includes(t), `--fs-${t} missing from sheet TYPE`);
  const radii = list("RADII");
  for (const r of defined("r")) assert.ok(radii.includes(r), `--r-${r} missing from sheet RADII`);
  const motion = list("MOTION");
  for (const t of defined("t")) assert.ok(motion.includes(t), `--t-${t} missing from sheet MOTION`);
});

test("every token the sheet lists is still defined in styles.css", () => {
  for (const c of list("COLOURS")) assert.ok(css.includes(`${c}:`), `${c} listed on sheet but not defined`);
  for (const t of list("TYPE")) assert.ok(css.includes(`--fs-${t}:`), `--fs-${t} listed on sheet but not defined`);
  for (const r of list("RADII")) assert.ok(css.includes(`--r-${r}:`), `--r-${r} listed on sheet but not defined`);
  for (const t of list("MOTION")) assert.ok(css.includes(`--t-${t}:`), `--t-${t} listed on sheet but not defined`);
});

test("sheet space list covers every spacing token and chip size resolves once", () => {
  const m = sheet.match(/const SPACE = \[([^\]]*)\]/);
  assert.ok(m, "SPACE list missing from Sheet");
  const space = [...m[1].matchAll(/\d+/g)].map((x) => x[0]);
  for (const s of defined("sp")) assert.ok(space.includes(s), `--sp-${s} missing from sheet SPACE`);
  for (const s of space) assert.ok(css.includes(`--sp-${s}:`), `--sp-${s} listed on sheet but not defined`);
  // chip built var(--sp-…) twice (width and height)
  assert.ok(sheet.includes("const size = `var(--sp-${s})`;"), "space chip size not resolved once");
  assert.equal(sheet.split("var(--sp-${s})").length - 1, 1, "space var still built outside the const");
});

// Sheet item buttons built their on/eq class inline in JSX;
// resolve the item class once per row.
test("sheet items resolve item class once", () => {
  assert.ok(sheet.includes('const itemClass = ["vm-item", i === 0 && "on", i === 1 && "eq"].filter(Boolean).join(" ");'), "sheet item class not resolved once");
  assert.ok(sheet.includes("className={itemClass}"), "sheet item does not read itemClass");
  assert.ok(!sheet.includes('className={`vm-item ${i === 0'), "sheet item class still built inline in JSX");
});

// Sheet item buttons walked ITEM_DEFS fallback inline in JSX beside
// resolved itemClass; resolve the item name once per row.
test("sheet items resolve item name once", () => {
  assert.ok(sheet.includes("const itemName = ITEM_DEFS[id]?.name ?? id;"), "sheet item name not resolved once");
  assert.ok(sheet.includes("aria-label={itemName}"), "sheet item does not read itemName");
  assert.equal(sheet.split("aria-label={ITEM_DEFS").length - 1, 0, "sheet item name still built in JSX");
});
