import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { earthworksEmptyGuide } from "./earthworksEmptyGuide.ts";

// A, B, and You replace the layer count, and an uncut patch is only dots.
// The tools compare those depths. The line under the work says what the marks hide.

const cell = (index: number, depth: number, actor = false) => ({ index, depth, actor });

test("an uncut patch says nothing is dug, and names the marks as level", () => {
  assert.equal(
    earthworksEmptyGuide([cell(0, 0), cell(1, 0), cell(-1, 0, true)], "Backfill"),
    "Nothing dug in view. A is level.",
  );
  assert.equal(
    earthworksEmptyGuide([cell(0, 0), cell(1, 0)], "  Flatten  "),
    "Nothing dug in view. A and B are level.",
  );
  assert.equal(
    earthworksEmptyGuide([cell(0, 0), cell(1, 0, true)], "Terrace"),
    "Nothing dug in view. A and B are level.",
  );
  assert.equal(earthworksEmptyGuide([], "Backfill"), "No ground in view.");
  assert.equal(earthworksEmptyGuide([], "Flatten"), "No ground in view.");
  assert.equal(earthworksEmptyGuide([], "Terrace"), "No ground in view.");
});

test("Backfill says how deep A is, including when A is level and a neighbour is dug", () => {
  assert.equal(earthworksEmptyGuide([cell(0, 1)], "Backfill"), "A is 1 layer down.");
  assert.equal(earthworksEmptyGuide([cell(0, 2), cell(-1, 4)], "Backfill"), "A is 2 layers down.");
  assert.equal(earthworksEmptyGuide([cell(0, 4)], "Backfill"), "A is 4 layers down.");
  assert.equal(earthworksEmptyGuide([cell(0, 1.5)], "Backfill"), "A is 1.5 layers down.");
  assert.equal(
    earthworksEmptyGuide([cell(0, 0), cell(-1, 3)], "Backfill"),
    "A is level.",
  );
  // the first A wins when the grid repeats a mark
  assert.equal(
    earthworksEmptyGuide([cell(0, 1), cell(0, 5)], "Backfill"),
    "A is 1 layer down.",
  );
});

test("Flatten and Terrace say both depths the letters hide", () => {
  assert.equal(
    earthworksEmptyGuide([cell(0, 2), cell(1, 0)], "Flatten"),
    "A is 2 layers down. B is level.",
  );
  assert.equal(
    earthworksEmptyGuide([cell(0, 0), cell(1, 3)], "Terrace"),
    "A is level. B is 3 layers down.",
  );
  assert.equal(
    earthworksEmptyGuide([cell(0, 1), cell(1, 1)], "Flatten"),
    "A is 1 layer down. B is 1 layer down.",
  );
  assert.equal(
    earthworksEmptyGuide([cell(0, 0), cell(1, 0), cell(-1, 2)], "Terrace"),
    "A is level. B is level.",
  );
});

test("a dug cell you stand on, when it is not A or B, adds that depth", () => {
  assert.equal(
    earthworksEmptyGuide([cell(0, 2), cell(1, 0), cell(-1, 3, true)], "Flatten"),
    "A is 2 layers down. B is level. You are 3 layers down.",
  );
  assert.equal(
    earthworksEmptyGuide([cell(0, 1), cell(-1, 4, true)], "Backfill"),
    "A is 1 layer down. You are 4 layers down.",
  );
  // standing on A is already named as A
  assert.equal(
    earthworksEmptyGuide([cell(0, 2, true), cell(1, 1)], "Terrace"),
    "A is 2 layers down. B is 1 layer down.",
  );
  // standing on level ground adds nothing
  assert.equal(
    earthworksEmptyGuide([cell(0, 2), cell(1, 0), cell(-1, 0, true)], "Flatten"),
    "A is 2 layers down. B is level.",
  );
});

test("a mark off the grid, or a depth that is not a layer count, says so", () => {
  assert.equal(earthworksEmptyGuide([cell(1, 2)], "Backfill"), "A is off this grid.");
  assert.equal(earthworksEmptyGuide([cell(-1, 1)], "Flatten"), "A and B are off this grid.");
  assert.equal(earthworksEmptyGuide([cell(1, 2)], "Terrace"), "A is off this grid.");
  assert.equal(earthworksEmptyGuide([cell(0, 2)], "Flatten"), "B is off this grid.");

  for (const depth of [Number.NaN, Number.POSITIVE_INFINITY, Number.NEGATIVE_INFINITY, -1]) {
    assert.equal(earthworksEmptyGuide([cell(0, depth)], "Backfill"), "A has no readable depth.", String(depth));
  }
  assert.equal(
    earthworksEmptyGuide([cell(0, Number.NaN), cell(1, 2)], "Flatten"),
    "A has no readable depth.",
  );
  assert.equal(
    earthworksEmptyGuide([cell(0, 2), cell(1, Number.NaN)], "Terrace"),
    "B has no readable depth.",
  );
  assert.equal(
    earthworksEmptyGuide([cell(0, -1), cell(1, Number.POSITIVE_INFINITY)], "Flatten"),
    "A and B have no readable depth.",
  );
});

test("a work this panel does not offer says nothing", () => {
  const cells = [cell(0, 0), cell(1, 2)];
  assert.equal(earthworksEmptyGuide(cells, "Cut"), "");
  assert.equal(earthworksEmptyGuide(cells, ""), "");
  assert.equal(earthworksEmptyGuide(cells, "   "), "");
  assert.equal(earthworksEmptyGuide(cells, "backfill"), "");
  assert.equal(earthworksEmptyGuide([], "Cut"), "");
});

test("the open panel shows the guide as text under the work line", () => {
  const src = readFileSync(new URL("./Earthworks.tsx", import.meta.url), "utf8");
  assert.ok(src.includes('import { earthworksEmptyGuide } from "./earthworksEmptyGuide"'), "guide helper is not used");
  assert.ok(
    src.includes("const guide = earthworksEmptyGuide(state.cells, state.work);"),
    "the guide is not read from the open grid",
  );
  assert.equal(src.split("earthworksEmptyGuide(").length - 1, 1, "the guide is asked more than once, or not at all");
  const open = src.indexOf("if (!state.open)");
  const guide = src.indexOf("const guide = earthworksEmptyGuide(state.cells, state.work);");
  const work = src.indexOf('Restore one layer at A.');
  const shown = src.indexOf("{guide && <small>{guide}</small>}");
  const status = src.indexOf('<span role="status">{state.status}</span>');
  assert.ok(open >= 0 && guide > open && work > guide && shown > work && status > shown, "the guide is not visible text under the work line");
  assert.equal(src.includes("aria-label={guide}"), false, "the guide is only an accessible name");
  assert.equal(src.includes("title={guide}"), false, "the guide is only a tooltip");
  assert.ok(
    src.includes('{c.actor ? "You" : c.index === 0 ? "A" : c.index === 1 ? "B" : c.depth || "·"}'),
    "cell marks changed",
  );
  assert.ok(
    src.includes('{state.busy ? "Saving…" : "Apply " + state.work}'),
    "visible apply label changed",
  );
});
