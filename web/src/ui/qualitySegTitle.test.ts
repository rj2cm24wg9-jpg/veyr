import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { qualitySegTitle } from "./qualitySegTitle.ts";

// The design sheet draws Low, Medium and High as a graphics segment.
// The chosen level is only the "on" class, and none of them had a hover title.

test("a quality segment title names the level and whether it is selected", () => {
  assert.equal(qualitySegTitle("Low", true), "Low quality, selected");
  assert.equal(qualitySegTitle("Low", false), "Low quality, not selected");
  assert.equal(qualitySegTitle("Medium", true), "Medium quality, selected");
  assert.equal(qualitySegTitle("Medium", false), "Medium quality, not selected");
  assert.equal(qualitySegTitle("High", true), "High quality, selected");
  assert.equal(qualitySegTitle("High", false), "High quality, not selected");
  assert.equal(qualitySegTitle("  Ultra  ", true), "Ultra quality, selected");
  assert.equal(qualitySegTitle("  Cinematic  ", false), "Cinematic quality, not selected");
  assert.equal(qualitySegTitle("selected", true), "selected quality, selected");
  assert.equal(qualitySegTitle("", true), "selected");
  assert.equal(qualitySegTitle("   ", true), "selected");
  assert.equal(qualitySegTitle("", false), "not selected");
  assert.equal(qualitySegTitle("   ", false), "not selected");
});

test("quality segment buttons show that title and keep Low as the chosen sample", () => {
  const src = readFileSync(new URL("./Sheet.tsx", import.meta.url), "utf8");
  assert.ok(src.includes('import { qualitySegTitle } from "./qualitySegTitle";'), "segment does not use the title helper");
  assert.ok(
    src.includes('<button className="on" title={qualitySegTitle("Low", true)}>Low</button>'),
    "the selected Low level has no title",
  );
  assert.ok(
    src.includes('<button title={qualitySegTitle("Medium", false)}>Medium</button>'),
    "the Medium level has no title",
  );
  assert.ok(
    src.includes('<button title={qualitySegTitle("High", false)}>High</button>'),
    "the High level has no title",
  );
  assert.equal(src.split("qualitySegTitle(").length - 1, 3, "a quality level is still untitled, or another control uses the helper");
  assert.equal(src.split(">Low</button>").length - 1, 1, "Low visible name changed");
  assert.equal(src.split(">Medium</button>").length - 1, 1, "Medium visible name changed");
  assert.equal(src.split(">High</button>").length - 1, 1, "High visible name changed");
  assert.equal(src.includes('<button className="on">Low</button>'), false, "Low is still untitled");
  assert.equal(src.includes("<button>Medium</button>"), false, "Medium is still untitled");
  assert.equal(src.includes("<button>High</button>"), false, "High is still untitled");
  assert.equal(src.includes("setQuality"), false, "the sheet sample now changes the saved quality");
  assert.equal(src.includes('className="on">Quests</button>'), true, "Quests tab changed");
  assert.equal(src.includes("<button>Marks</button>"), true, "Marks tab changed");
  assert.equal(src.includes("<button>Finds</button>"), true, "Finds tab changed");
});
