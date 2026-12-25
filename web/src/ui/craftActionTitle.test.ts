import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";

// Craft and upgrade rows already named the cost, the lock and what is
// missing. Hover showed nothing, because that sentence was only the
// accessible name. One local string is both the tooltip and the name.

test("upgrade and craft row buttons share one label for the tooltip and the name", () => {
  const src = readFileSync(new URL("./Crafting.tsx", import.meta.url), "utf8");
  assert.ok(
    src.includes('const upgradeLabel = `Upgrade ${station.name} to Tier 2: ${station.cost}${station.ok ? "" : hud.home?.busy ? ", busy" : ", not enough materials"}`;'),
    "upgrade label is not the station, the cost and why it is locked",
  );
  assert.equal(src.split("Upgrade ${station.name} to Tier 2:").length - 1, 1, "upgrade sentence is written more than once");
  assert.ok(
    src.includes('<button className="vm-mbtn small primary" title={upgradeLabel} aria-label={upgradeLabel} disabled={!r.u.ok || busy} onClick={() => api.upgradeStation(r.u.key)}>Upgrade to Tier 2</button>'),
    "upgrade tooltip does not share its label",
  );
  assert.ok(
    src.includes('const craftLabel = `Craft ${c.name}: ${c.have}${c.stationLock ? `. ${c.stationLock}` : c.locked ? `. Unlocks at level ${c.level}` : c.ok ? "" : !c.can ? `. Needs ${station}` : c.limit === 0 ? ". Healing items full" : ". Not enough materials"}`;'),
    "craft label is not the recipe, the cost and why it is locked",
  );
  assert.equal(src.split("Craft ${c.name}: ${c.have}").length - 1, 1, "craft sentence is written more than once");
  assert.ok(
    src.includes('<button className="vm-mbtn small primary" title={craftLabel} aria-label={craftLabel} disabled={!r.c.ok || busy} onClick={() => { pick(r.key); void craft(r.c.id, 1); }}>Craft</button>'),
    "craft tooltip does not share its label",
  );
});
