import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { sheetCloseTitle } from "./sheetCloseTitle.ts";

// The interface sheet draws close buttons with an accessible name and
// no tooltip. Hover should say Close, and name the panel when the sheet
// already does.

test("a sheet close title is Close, and names the panel when one is given", () => {
  assert.equal(sheetCloseTitle(), "Close");
  assert.equal(sheetCloseTitle(""), "Close");
  assert.equal(sheetCloseTitle("   "), "Close");
  assert.equal(sheetCloseTitle("Journal"), "Close Journal");
  assert.equal(sheetCloseTitle("  Journal  "), "Close Journal");
  assert.equal(sheetCloseTitle("Map"), "Close Map");
  assert.equal(sheetCloseTitle("Close"), "Close Close");
});

test("sheet close buttons show that title and keep the accessible name", () => {
  const src = readFileSync(new URL("./Sheet.tsx", import.meta.url), "utf8");
  assert.ok(src.includes('import { sheetCloseTitle } from "./sheetCloseTitle";'), "close buttons do not use the title helper");
  assert.ok(
    src.includes('<button className="vm-icon" aria-label="Close" title={sheetCloseTitle()}>'),
    "the sample close button has no plain Close title",
  );
  assert.ok(
    src.includes('<button className="vm-icon" aria-label="Close" title={sheetCloseTitle("Journal")}>'),
    "the journal close button does not name the panel",
  );
  assert.equal(src.split('aria-label="Close"').length - 1, 2, "a close button lost or gained an accessible name");
  assert.equal(src.split('title={sheetCloseTitle(').length - 1, 2, "a close button has no title");
  assert.equal(src.split('<Glyph name="close" size={22} />').length - 1, 2, "close glyph changed");
  assert.equal(src.includes("<h2>Journal</h2>"), true, "journal heading changed");
});
