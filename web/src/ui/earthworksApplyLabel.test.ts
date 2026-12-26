import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { earthworksApplyLabel } from "./earthworksApplyLabel.ts";

// Apply disabled with no spoken reason: busy while the save is in
// flight, or the plan is not ready. The status span already says why.
test("apply label says saving, the panel status, or that it is ready", () => {
  const ready = { valid: true, busy: false, status: "Use 2 soil" };
  assert.equal(earthworksApplyLabel({ work: "Backfill", ...ready }), "Apply Backfill");
  assert.equal(earthworksApplyLabel({ work: "Flatten", ...ready, status: "Recover 1 stone" }), "Apply Flatten");
  assert.equal(earthworksApplyLabel({ work: "Terrace", ...ready, status: "" }), "Apply Terrace");

  assert.equal(earthworksApplyLabel({ work: "Backfill", valid: true, busy: true, status: "Use 2 soil" }), "Apply Backfill, saving");
  assert.equal(earthworksApplyLabel({ work: "Flatten", valid: false, busy: true, status: "Aim at an excavated cell." }), "Apply Flatten, saving");
  assert.equal(earthworksApplyLabel({ work: "Terrace", valid: false, busy: true, status: "" }), "Apply Terrace, saving");

  assert.equal(earthworksApplyLabel({ work: "Backfill", valid: false, busy: false, status: "" }), "Apply Backfill, choose cells first");
  assert.equal(earthworksApplyLabel({ work: "Flatten", valid: false, busy: false, status: "   " }), "Apply Flatten, choose cells first");
  assert.equal(
    earthworksApplyLabel({ work: "Backfill", valid: false, busy: false, status: "Aim at an excavated cell." }),
    "Apply Backfill, Aim at an excavated cell.",
  );
  assert.equal(
    earthworksApplyLabel({ work: "Terrace", valid: false, busy: false, status: "Not enough fill material." }),
    "Apply Terrace, Not enough fill material.",
  );
  assert.equal(
    earthworksApplyLabel({ work: "Flatten", valid: false, busy: false, status: "Already at that grade." }),
    "Apply Flatten, Already at that grade.",
  );
});

test("the apply button speaks the helper and still disables while busy or invalid", () => {
  const src = readFileSync(new URL("./Earthworks.tsx", import.meta.url), "utf8");
  assert.ok(src.includes('import { earthworksApplyLabel } from "./earthworksApplyLabel"'), "apply label helper is not used");
  assert.ok(
    src.includes('disabled={!state.valid || state.busy} aria-label={earthworksApplyLabel(state)}'),
    "apply button does not say why it is disabled",
  );
  assert.ok(
    src.includes('{state.busy ? "Saving…" : "Apply " + state.work}'),
    "visible apply label changed",
  );
});
