import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { homesteadBuildLabel } from "./homesteadBuildLabel.ts";

// The build buttons announce what they do. Hover showed only the short
// visible word, and a disabled Place or Remove said nothing about why.
// The title repeats the accessible name.

const placeAria = (piece: string, removing: boolean, busy: boolean, valid: boolean, status: string) =>
  `${removing ? "Remove piece" : `Place ${piece}`}${busy ? ", busy" : !valid ? `, ${status || "not ready"}` : ""}`;

test("entry, rotate and salvage titles match their accessible names", () => {
  assert.equal(homesteadBuildLabel({ control: "entry" }), "Open homestead building");
  for (const piece of ["Wall", "Doorway", "Wood Gate", "", "Place Wall"]) {
    assert.equal(homesteadBuildLabel({ control: "rotate", piece }), `Rotate ${piece}`, piece);
  }
  assert.equal(homesteadBuildLabel({ control: "salvage", removing: false }), "Enter salvage mode");
  assert.equal(homesteadBuildLabel({ control: "salvage", removing: true }), "Leave salvage mode");
});

test("place and remove titles match the accessible name, including busy and not ready", () => {
  const pieces = ["Wall", "Doorway", ""];
  const flags = [false, true];
  const statuses = ["", "   ", "Too far", "not ready", "Aim at the ground."];
  for (const piece of pieces) {
    for (const removing of flags) {
      for (const busy of flags) {
        for (const valid of flags) {
          for (const status of statuses) {
            assert.equal(
              homesteadBuildLabel({ control: "place", piece, removing, busy, valid, status }),
              placeAria(piece, removing, busy, valid, status),
              JSON.stringify({ piece, removing, busy, valid, status }),
            );
          }
        }
      }
    }
  }
  assert.equal(
    homesteadBuildLabel({ control: "place", piece: "Wall", removing: false, busy: false, valid: true, status: "Too far" }),
    "Place Wall",
  );
  assert.equal(
    homesteadBuildLabel({ control: "place", piece: "Wall", removing: false, busy: true, valid: true, status: "" }),
    "Place Wall, busy",
  );
  assert.equal(
    homesteadBuildLabel({ control: "place", piece: "Wall", removing: false, busy: true, valid: false, status: "Too far" }),
    "Place Wall, busy",
  );
  assert.equal(
    homesteadBuildLabel({ control: "place", piece: "Doorway", removing: false, busy: false, valid: false, status: "Too far" }),
    "Place Doorway, Too far",
  );
  assert.equal(
    homesteadBuildLabel({ control: "place", piece: "Doorway", removing: false, busy: false, valid: false, status: "" }),
    "Place Doorway, not ready",
  );
  assert.equal(
    homesteadBuildLabel({ control: "place", piece: "Wall", removing: true, busy: false, valid: true, status: "Too far" }),
    "Remove piece",
  );
  assert.equal(
    homesteadBuildLabel({ control: "place", piece: "Wall", removing: true, busy: false, valid: false, status: "" }),
    "Remove piece, not ready",
  );
  assert.equal(
    homesteadBuildLabel({ control: "place", piece: "Wall", removing: true, busy: true, valid: false, status: "" }),
    "Remove piece, busy",
  );
});

test("build buttons title the helper and keep the accessible names", () => {
  const src = readFileSync(new URL("./Homestead.tsx", import.meta.url), "utf8");
  assert.ok(src.includes('import { homesteadBuildLabel } from "./homesteadBuildLabel";'), "build buttons do not use the label helper");
  assert.ok(
    src.includes('aria-label="Open homestead building" title={homesteadBuildLabel({ control: "entry" })}'),
    "entry tooltip is not the open name",
  );
  assert.ok(
    src.includes('aria-label={`Rotate ${piece}`} title={homesteadBuildLabel({ control: "rotate", piece })}'),
    "rotate tooltip does not name the piece",
  );
  assert.ok(
    src.includes('aria-label={removing ? "Leave salvage mode" : "Enter salvage mode"} title={homesteadBuildLabel({ control: "salvage", removing })}'),
    "salvage tooltip does not name the mode change",
  );
  assert.ok(
    src.includes('aria-label={`${removing ? "Remove piece" : `Place ${piece}`}${busy ? ", busy" : !valid ? `, ${status || "not ready"}` : ""}`} title={homesteadBuildLabel({ control: "place", piece, removing, busy, valid, status })}'),
    "place tooltip does not name the piece or why it is disabled",
  );
  assert.equal(src.split("homesteadBuildLabel(").length - 1, 4, "build title helper names a control outside the four build buttons");
  assert.ok(
    src.includes('<button aria-label="Exit build mode" onClick={() => api.build("toggle")}><X size={18} /></button>'),
    "exit build button changed",
  );
  assert.ok(
    src.includes('<button ref={closeRef} aria-label={`Close ${chest.name}`} onClick={() => api.build("closeChest")}><X size={18} /></button>'),
    "chest close button changed",
  );
});
