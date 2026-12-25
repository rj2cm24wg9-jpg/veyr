import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { PLAY_ITEMS } from "../game/data/items.ts";
import { BUILD, pieceKinds } from "../game/systems/homestead.ts";
import { pieceLabel } from "./buildHelp.ts";
import { homesteadPieceTitle } from "./homesteadPieceTitle.ts";

// Piece buttons announce the name and the material cost, and mark the
// chosen piece pressed. Hover showed only the short name. The cost row
// shows the selected piece alone, so the title repeats that name.

const nameOf = (id: string) => PLAY_ITEMS[id]?.name;

test("every piece button title matches its accessible name", () => {
  const kinds = pieceKinds();
  assert.ok(kinds.length > 1, "no pieces to title");
  for (const kind of kinds) {
    const def = BUILD[kind];
    const title = homesteadPieceTitle(def.name, def.cost, nameOf);
    assert.equal(title, pieceLabel(def.name, def.cost, nameOf), kind);
    assert.equal(title.startsWith(`${def.name}: `), true, kind);
  }
});

test("a missing material name stays in the title, in the same words as the accessible name", () => {
  const wood = (id: string) => (id === "mat_wood" ? "Wood" : undefined);
  assert.equal(homesteadPieceTitle("Wall", [["mat_wood", 4]], () => undefined), pieceLabel("Wall", [["mat_wood", 4]], () => undefined));
  assert.equal(homesteadPieceTitle("Wall", [["mat_wood", 4]], () => undefined), "Wall: 4 mat_wood");
  assert.equal(
    homesteadPieceTitle("Doorway", [["mat_wood", 3], ["mat_stone", 2]], wood),
    pieceLabel("Doorway", [["mat_wood", 3], ["mat_stone", 2]], wood),
  );
  assert.equal(homesteadPieceTitle("Doorway", [["mat_wood", 3], ["mat_stone", 2]], wood), "Doorway: 3 Wood, 2 mat_stone");
  assert.equal(homesteadPieceTitle("Marker", [], nameOf), pieceLabel("Marker", [], nameOf));
});

test("piece buttons title the helper and keep the accessible name and pressed state", () => {
  const src = readFileSync(new URL("./Homestead.tsx", import.meta.url), "utf8");
  assert.ok(src.includes('import { homesteadPieceTitle } from "./homesteadPieceTitle";'), "piece buttons do not use the title helper");
  assert.ok(
    src.includes("aria-label={pieceLabel(def.name, def.cost, (id) => PLAY_ITEMS[id]?.name)}"),
    "piece button dropped its accessible name",
  );
  assert.ok(
    src.includes("title={homesteadPieceTitle(def.name, def.cost, (id) => PLAY_ITEMS[id]?.name)}"),
    "piece button has no cost title",
  );
  assert.ok(src.includes("aria-pressed={kind === selected && !removing}"), "piece button dropped its pressed state");
  assert.equal(src.split("homesteadPieceTitle(").length - 1, 1, "piece title helper is used outside the picker");
  assert.ok(
    src.includes('<button className="vm-home-entry vm-home-toggle" aria-label="Open homestead building" onClick={() => api.build("toggle")}>'),
    "entry button changed",
  );
  assert.ok(
    src.includes('<button aria-label="Exit build mode" onClick={() => api.build("toggle")}><X size={18} /></button>'),
    "exit build button changed",
  );
  assert.ok(
    src.includes('<button ref={closeRef} aria-label={`Close ${chest.name}`} onClick={() => api.build("closeChest")}><X size={18} /></button>'),
    "chest close button changed",
  );
  assert.ok(src.includes('aria-label={`Rotate ${piece}`} onClick={() => api.build("rotate")}'), "rotate button changed");
});
