import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";

const sheet = readFileSync(new URL("./Sheet.tsx", import.meta.url), "utf8");

// Sheet item buttons already name the material for a screen reader.
// A mouse hover showed nothing. The tooltip must use that same name
// expression, on the same button, and nowhere else.
const NAME = "ITEM_DEFS[id]?.name ?? id";

test("sheet item buttons title the same name the label speaks", () => {
  const button = sheet.match(/<button key=\{id\}[^>]*>/);
  assert.ok(button, "sheet item button missing");
  assert.ok(button[0].includes(`aria-label={${NAME}}`), "item label is not the item name");
  assert.ok(button[0].includes(`title={${NAME}}`), "item title does not share the name expression");
  assert.equal(sheet.split(NAME).length - 1, 2, "item name expression is not shared by label and title alone");
});
