import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { craftDetailLabel } from "./craftDetailLabel.ts";

// Detail Craft / Upgrade announced only the visible words, so a screen
// reader never heard which recipe or station, or why the button was dead.
// The words match the list row. Busy is the extra case: the request in
// flight disables a button the list would still call ready.

const craft = {
  kind: "craft" as const,
  name: "Field Bandage",
  cost: "Cloth 1/1",
  station: "Hands",
  locked: false,
  level: 1,
  ok: true,
  can: true,
  busy: false,
};

test("a ready craft names the item and its cost", () => {
  assert.equal(craftDetailLabel(craft), "Craft Field Bandage: Cloth 1/1");
  assert.equal(
    craftDetailLabel({ ...craft, name: "Torch", cost: "Wood 2/1 · Fibre 0/1" }),
    "Craft Torch: Wood 2/1 · Fibre 0/1",
  );
});

test("a craft in flight says busy only when nothing else disables it", () => {
  assert.equal(craftDetailLabel({ ...craft, busy: true }), "Craft Field Bandage: Cloth 1/1, busy");
  assert.equal(
    craftDetailLabel({ ...craft, ok: false, busy: true, cost: "Cloth 0/1" }),
    "Craft Field Bandage: Cloth 0/1. Not enough materials",
  );
});

test("a locked craft says the station lock, or the level when that is all", () => {
  assert.equal(
    craftDetailLabel({ ...craft, ok: false, can: false, stationLock: "Requires Forge · Tier 2" }),
    "Craft Field Bandage: Cloth 1/1. Requires Forge · Tier 2",
  );
  assert.equal(
    craftDetailLabel({ ...craft, ok: false, can: false, stationLock: "Base stations: single-player only for now" }),
    "Craft Field Bandage: Cloth 1/1. Base stations: single-player only for now",
  );
  assert.equal(
    craftDetailLabel({ ...craft, ok: false, locked: true, level: 8 }),
    "Craft Field Bandage: Cloth 1/1. Unlocks at level 8",
  );
  // the station lock is the line the list speaks, even when the level flag is set
  assert.equal(
    craftDetailLabel({ ...craft, ok: false, can: false, locked: true, level: 8, stationLock: "Unlocks at level 8", busy: true }),
    "Craft Field Bandage: Cloth 1/1. Unlocks at level 8",
  );
  assert.equal(
    craftDetailLabel({ ...craft, stationLock: "" }),
    "Craft Field Bandage: Cloth 1/1",
  );
});

test("the wrong station, a full healing belt, and short materials each say why", () => {
  assert.equal(
    craftDetailLabel({ ...craft, ok: false, can: false, station: "Loom" }),
    "Craft Field Bandage: Cloth 1/1. Needs Loom",
  );
  // a station lock is more specific than the bare station name, so it wins
  assert.equal(
    craftDetailLabel({ ...craft, ok: false, can: false, station: "Loom", stationLock: "Requires Loom · Tier 1" }),
    "Craft Field Bandage: Cloth 1/1. Requires Loom · Tier 1",
  );
  assert.equal(
    craftDetailLabel({ ...craft, ok: false, limit: 0 }),
    "Craft Field Bandage: Cloth 1/1. Healing items full",
  );
  assert.equal(
    craftDetailLabel({ ...craft, ok: false, limit: 0, can: false, station: "Alchemy Bench" }),
    "Craft Field Bandage: Cloth 1/1. Needs Alchemy Bench",
  );
  assert.equal(
    craftDetailLabel({ ...craft, ok: false, cost: "Cloth 0/1" }),
    "Craft Field Bandage: Cloth 0/1. Not enough materials",
  );
  assert.equal(
    craftDetailLabel({ ...craft, ok: false, limit: 3, cost: "Cloth 0/2" }),
    "Craft Field Bandage: Cloth 0/2. Not enough materials",
  );
  // ready wins over a stale limit, same as the list row
  assert.equal(craftDetailLabel({ ...craft, ok: true, limit: 0 }), "Craft Field Bandage: Cloth 1/1");
});

const upgrade = {
  kind: "upgrade" as const,
  name: "Forge",
  cost: "Iron 5/5",
  ok: true,
  homeBusy: false,
  busy: false,
};

test("a ready upgrade names the station and its cost", () => {
  assert.equal(craftDetailLabel(upgrade), "Upgrade Forge to Tier 2: Iron 5/5");
  assert.equal(
    craftDetailLabel({ ...upgrade, name: "Loom", cost: "Fibre 2/4 · Wood 1/2" }),
    "Upgrade Loom to Tier 2: Fibre 2/4 · Wood 1/2",
  );
});

test("a disabled upgrade says busy or not enough materials", () => {
  assert.equal(
    craftDetailLabel({ ...upgrade, ok: false, homeBusy: true }),
    "Upgrade Forge to Tier 2: Iron 5/5, busy",
  );
  assert.equal(
    craftDetailLabel({ ...upgrade, ok: false, homeBusy: true, cost: "Iron 1/5" }),
    "Upgrade Forge to Tier 2: Iron 1/5, busy",
  );
  assert.equal(
    craftDetailLabel({ ...upgrade, ok: false, cost: "Iron 1/5" }),
    "Upgrade Forge to Tier 2: Iron 1/5, not enough materials",
  );
  assert.equal(craftDetailLabel({ ...upgrade, busy: true }), "Upgrade Forge to Tier 2: Iron 5/5, busy");
  // short materials stay the reason while a craft is also in flight
  assert.equal(
    craftDetailLabel({ ...upgrade, ok: false, busy: true, cost: "Iron 0/5" }),
    "Upgrade Forge to Tier 2: Iron 0/5, not enough materials",
  );
});

test("the detail buttons speak the helper and keep their visible text", () => {
  const src = readFileSync(new URL("./Crafting.tsx", import.meta.url), "utf8");
  assert.ok(src.includes('import { craftDetailLabel } from "./craftDetailLabel"'), "detail label helper is not used");
  assert.equal(src.split("craftDetailLabel(").length - 1, 2, "detail label computed more or less than once per button");
  assert.ok(src.includes("aria-label={detailUpgradeLabel} disabled={!sel.u.ok || busy}"), "upgrade detail button does not say why it is disabled");
  assert.ok(src.includes("aria-label={detailCraftLabel} disabled={!sel.c.ok || busy}"), "craft detail button does not say why it is disabled");
  assert.ok(src.includes(">Upgrade to Tier 2</button>"), "upgrade visible text changed");
  assert.ok(src.includes('{busy ? "Crafting…" : n > 1 ? `Craft ${n}` : "Craft"}'), "craft visible text changed");
  assert.ok(src.includes("homeBusy: !!hud.home?.busy"), "upgrade detail label does not use the homestead busy flag");
  assert.ok(src.includes("stationLock: sel.c.stationLock"), "craft detail label does not receive the station lock");
  assert.ok(src.includes("limit: sel.c.limit"), "craft detail label does not receive the healing limit");
  // list rows keep the labels this panel is mirroring
  assert.ok(src.includes("aria-label={`Upgrade ${station.name} to Tier 2: ${station.cost}"), "list upgrade label removed");
  assert.ok(src.includes("aria-label={`Craft ${c.name}: ${c.have}"), "list craft label removed");
});
