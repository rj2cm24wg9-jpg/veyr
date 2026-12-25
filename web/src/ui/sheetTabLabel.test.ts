import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { sheetTabLabel } from "./sheetTabLabel.ts";

// The design sheet draws Quests, Marks and Finds as tabs. The open tab
// is only the "on" class, and none of them had a hover title.

test("a sheet tab title names the tab and says when it is selected", () => {
  assert.equal(sheetTabLabel("Quests", true), "Quests, selected");
  assert.equal(sheetTabLabel("Marks", false), "Marks");
  assert.equal(sheetTabLabel("Finds"), "Finds");
  assert.equal(sheetTabLabel("  Places  ", true), "Places, selected");
  assert.equal(sheetTabLabel("  Bestiary  "), "Bestiary");
  assert.equal(sheetTabLabel("selected", true), "selected, selected");
  assert.equal(sheetTabLabel("", true), "selected");
  assert.equal(sheetTabLabel("   ", true), "selected");
  assert.equal(sheetTabLabel("", false), "");
  assert.equal(sheetTabLabel("   "), "");
});

test("sheet tabs show that title and keep their visible names", () => {
  const src = readFileSync(new URL("./Sheet.tsx", import.meta.url), "utf8");
  assert.ok(src.includes('import { sheetTabLabel } from "./sheetTabLabel";'), "tabs do not use the title helper");
  assert.ok(
    src.includes('<button className="on" title={sheetTabLabel("Quests", true)}>Quests</button>'),
    "the open Quests tab has no selected title",
  );
  assert.ok(
    src.includes('<button title={sheetTabLabel("Marks")}>Marks</button>'),
    "the Marks tab has no title",
  );
  assert.ok(
    src.includes('<button title={sheetTabLabel("Finds")}>Finds</button>'),
    "the Finds tab has no title",
  );
  assert.equal(src.split("sheetTabLabel(").length - 1, 3, "a sheet tab is still untitled, or another control uses the helper");
  assert.equal(src.split(">Quests</button>").length - 1, 1, "Quests visible name changed");
  assert.equal(src.split(">Marks</button>").length - 1, 1, "Marks visible name changed");
  assert.equal(src.split(">Finds</button>").length - 1, 1, "Finds visible name changed");
  assert.equal(src.includes('<button className="on">Quests</button>'), false, "Quests tab is still untitled");
  assert.equal(src.includes("<button>Marks</button>"), false, "Marks tab is still untitled");
  assert.equal(src.includes("<button>Finds</button>"), false, "Finds tab is still untitled");
  assert.equal(src.includes('className="on">Low</button>'), true, "Low sample button changed");
});
