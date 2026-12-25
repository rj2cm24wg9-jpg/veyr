import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { buildControlLabel } from "./buildControlLabel.ts";

// Place and Rotate name the selected piece. Salvage and Remove do not:
// the piece you take down is the one under the aim, not the catalog pick.

test("rotate and place name the action and the selected piece", () => {
  assert.equal(buildControlLabel("rotate", { piece: "Wall" }), "Rotate Wall");
  assert.equal(buildControlLabel("rotate", { piece: "Flat roof" }), "Rotate Flat roof");
  assert.equal(buildControlLabel("rotate", { piece: "Torch post" }), "Rotate Torch post");
  assert.equal(buildControlLabel("rotate", { piece: "" }), "Rotate");
  assert.equal(
    buildControlLabel("place", { piece: "Chest", removing: false, busy: false, valid: true, status: "" }),
    "Place Chest",
  );
  assert.equal(
    buildControlLabel("place", { piece: "Bedroll", removing: false, busy: false, valid: true, status: "Ready to place" }),
    "Place Bedroll",
  );
  assert.equal(
    buildControlLabel("place", { piece: "", removing: false, busy: false, valid: true, status: "" }),
    "Place ",
  );
});

test("a disabled place control says busy, or why it is not ready", () => {
  const blocked = { piece: "Wall", removing: false, valid: false, status: "Something is in the way." };
  assert.equal(buildControlLabel("place", { ...blocked, busy: true }), "Place Wall, busy");
  assert.equal(buildControlLabel("place", { ...blocked, busy: true, status: "" }), "Place Wall, busy");
  assert.equal(buildControlLabel("place", { ...blocked, busy: false }), "Place Wall, Something is in the way.");
  assert.equal(buildControlLabel("place", { ...blocked, busy: false, status: "" }), "Place Wall, not ready");
  assert.equal(buildControlLabel("place", { ...blocked, busy: false, status: "   " }), "Place Wall,    ");
  assert.equal(
    buildControlLabel("place", { piece: "Palisade", removing: true, busy: true, valid: false, status: "Aim at a piece to salvage." }),
    "Remove piece, busy",
  );
  assert.equal(
    buildControlLabel("place", { piece: "Palisade", removing: true, busy: false, valid: false, status: "Aim at a piece to salvage." }),
    "Remove piece, Aim at a piece to salvage.",
  );
  assert.equal(
    buildControlLabel("place", { piece: "Palisade", removing: true, busy: false, valid: false, status: "" }),
    "Remove piece, not ready",
  );
  assert.equal(
    buildControlLabel("place", { piece: "Palisade", removing: true, busy: false, valid: true, status: "Ready to salvage" }),
    "Remove piece",
  );
});

test("salvage names the mode change and does not claim the catalog piece", () => {
  assert.equal(buildControlLabel("salvage", { removing: false, piece: "Wall" }), "Enter salvage mode");
  assert.equal(buildControlLabel("salvage", { removing: true, piece: "Wall" }), "Leave salvage mode");
  assert.equal(buildControlLabel("salvage", {}), "Enter salvage mode");
  assert.equal(buildControlLabel("salvage", { removing: true }), "Leave salvage mode");
});

test("exit names the action and the selected piece when one is known", () => {
  assert.equal(buildControlLabel("exit", { piece: "Palisade" }), "Exit build mode, Palisade");
  assert.equal(buildControlLabel("exit", { piece: "Torch post" }), "Exit build mode, Torch post");
  assert.equal(buildControlLabel("exit", { piece: "Wall", removing: true }), "Exit build mode, Wall");
  assert.equal(buildControlLabel("exit", { piece: "" }), "Exit build mode");
  assert.equal(buildControlLabel("exit", { piece: "   " }), "Exit build mode");
  assert.equal(buildControlLabel("exit", {}), "Exit build mode");
});

test("build controls take their hover title from the helper and keep their spoken names", () => {
  const src = readFileSync(new URL("./Homestead.tsx", import.meta.url), "utf8");
  assert.ok(src.includes('import { buildControlLabel } from "./buildControlLabel";'), "builder does not use the label helper");
  assert.ok(src.includes('const exitLabel = buildControlLabel("exit", { piece });'), "exit label is not computed once");
  assert.ok(src.includes('const rotateLabel = buildControlLabel("rotate", { piece });'), "rotate label is not computed once");
  assert.ok(src.includes('const salvageLabel = buildControlLabel("salvage", { removing });'), "salvage label is not computed once");
  assert.ok(
    src.includes('const placeLabel = buildControlLabel("place", { piece, removing, busy, valid, status });'),
    "place label is not computed once",
  );
  assert.equal(src.split("buildControlLabel(").length - 1, 4, "a build control label is computed more than once");
  assert.ok(src.includes("<button title={exitLabel} aria-label={exitLabel} onClick={() => api.build(\"toggle\")}>"), "exit has no shared title and name");
  assert.ok(
    src.includes('title={rotateLabel} aria-label={`Rotate ${piece}`}'),
    "rotate title is missing, or its spoken name no longer names the piece",
  );
  assert.ok(
    src.includes('title={salvageLabel} aria-label={removing ? "Leave salvage mode" : "Enter salvage mode"}'),
    "salvage title is missing, or its spoken name no longer names the mode change",
  );
  assert.ok(
    src.includes('title={placeLabel} aria-label={`${removing ? "Remove piece" : `Place ${piece}`}${busy ? ", busy" : !valid ? `, ${status || "not ready"}` : ""}`}'),
    "place title is missing, or its spoken name no longer names the piece and the disabled reason",
  );
  assert.ok(src.includes("Rotate <kbd>"), "rotate visible text changed");
  assert.ok(src.includes("> Salvage"), "salvage visible text changed");
  assert.ok(src.includes('{removing ? "Remove" : "Place"}'), "place visible text changed");
});
