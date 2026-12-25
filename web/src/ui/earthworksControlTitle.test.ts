import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { earthworksApplyLabel } from "./earthworksApplyLabel.ts";
import { earthworksControlTitle } from "./earthworksControlTitle.ts";

// Entry, close, work modes, fill and rotate had no hover text. Close
// already spoke its name. Apply already speaks through earthworksApplyLabel.
// A mode button shows only the mode; the tooltip also says if it is selected.

test("entry and close titles match the visible word and the close name", () => {
  assert.equal(earthworksControlTitle("entry"), "Earthworks");
  assert.equal(earthworksControlTitle("close"), "Close earthworks");
});

test("a work mode names itself and whether it is selected", () => {
  for (const mode of ["Backfill", "Flatten", "Terrace"]) {
    assert.equal(earthworksControlTitle("mode", mode, true), `${mode}, selected`);
    assert.equal(earthworksControlTitle("mode", mode, false), `${mode}, not selected`);
  }
  assert.notEqual(earthworksControlTitle("mode", "Backfill", true), earthworksControlTitle("mode", "Backfill", false));
});

test("fill and rotate titles match the visible action", () => {
  assert.equal(earthworksControlTitle("fill", "Soil"), "Fill · Soil");
  assert.equal(earthworksControlTitle("fill", "Stone"), "Fill · Stone");
  assert.equal(earthworksControlTitle("fill", "Loam"), "Fill · Loam");
  for (const facing of ["E", "N", "W", "S"]) {
    assert.equal(earthworksControlTitle("rotate", facing), `Rotate · ${facing}`);
  }
  assert.equal(earthworksControlTitle("rotate", ""), "Rotate · ");
});

test("apply keeps its spoken label, including why a disabled press does nothing", () => {
  const ready = { work: "Terrace", valid: true, busy: false, status: "Use 2 soil" };
  assert.equal(earthworksApplyLabel(ready), "Apply Terrace");
  assert.equal(earthworksApplyLabel({ ...ready, busy: true }), "Apply Terrace, saving");
  assert.equal(earthworksApplyLabel({ ...ready, valid: false, status: "" }), "Apply Terrace, choose cells first");
});

test("earthworks controls show those titles, and the grid cells are left alone", () => {
  const src = readFileSync(new URL("./Earthworks.tsx", import.meta.url), "utf8");
  assert.ok(src.includes('import { earthworksControlTitle } from "./earthworksControlTitle";'), "controls do not use the title helper");
  assert.ok(src.includes('import { earthworksApplyLabel } from "./earthworksApplyLabel";'), "apply label helper was dropped");
  assert.ok(
    src.includes('className="vm-mbtn earth-entry" title={earthworksControlTitle("entry")} onClick={() => command("toggle")}>Earthworks</button>'),
    "entry button lost its title, label or handler",
  );
  assert.ok(
    src.includes('aria-label="Close earthworks" title={earthworksControlTitle("close")} onClick={() => command("toggle")}>×</button>'),
    "close button title does not match its name",
  );
  assert.ok(
    src.includes('aria-pressed={state.work === name} title={earthworksControlTitle("mode", name, state.work === name)} onClick={() => command(name)}>{name}</button>'),
    "mode button does not name the mode and whether it is selected",
  );
  assert.ok(src.includes('const fillTitle = earthworksControlTitle("fill", state.fill);'), "fill title is not computed once");
  assert.equal(src.split('earthworksControlTitle("fill"').length - 1, 1, "fill title is computed more than once");
  assert.ok(
    src.includes('<button title={fillTitle} onClick={() => command("material")}>{fillTitle}</button>'),
    "fill button title drifted from its visible action",
  );
  assert.ok(
    src.includes('const rotateTitle = earthworksControlTitle("rotate", ["E", "N", "W", "S"][state.turn] ?? "");'),
    "rotate title is not the same facing the button used to show",
  );
  assert.equal(src.split('earthworksControlTitle("rotate"').length - 1, 1, "rotate title is computed more than once");
  assert.ok(
    src.includes('{state.work !== "Backfill" && <button title={rotateTitle} onClick={() => command("rotate")}>{rotateTitle}</button>}'),
    "rotate button title drifted from its visible action",
  );
  assert.ok(
    src.includes('disabled={!state.valid || state.busy} aria-label={earthworksApplyLabel(state)} title={earthworksApplyLabel(state)}'),
    "apply hover title does not share the spoken label",
  );
  assert.ok(
    src.includes('{state.busy ? "Saving…" : "Apply " + state.work}'),
    "visible apply label changed",
  );
  assert.ok(
    src.includes('aria-label={`Cell ${c.x}, ${c.z}, depth ${c.depth / 2} m`}'),
    "grid cell spoken name changed",
  );
  const grid = src.slice(src.indexOf('className="earth-grid"'), src.indexOf('className="earth-options"'));
  assert.equal(grid.includes("title="), false, "grid cell buttons gained a title");
  assert.ok(src.includes('onClick={() => command("select", c.x, c.z)}'), "cell select handler changed");
});
