import test from "node:test";
import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import { PLAY_ITEMS, RECIPES } from "../src/game/data/items.ts";
import { ORES } from "../src/game/data/mining.ts";

const upgrade = RECIPES.find(r => r.id === "recipe_copper_pick");
const request = () => ({ action: randomUUID(), tool: "probe-1" });
const vein = { pos: [5, 1, 2], ore: "coal", host: 3, hidden: true, remaining: 1, zone: "over" };
const hit = { direction: "east", band: "near" };
const miss = { direction: null, band: null };

// Trusted fixture state. Position tuples are x, z, depth in cells.
function realm(overrides = {}) {
  return {
    world: "w", actor: "a", session: "current", member: true, expires: 120, now: 0,
    level: 2, crafts: [upgrade.id], probe: "probe-1", pick: "wpn_copper_pick",
    zone: "over", origin: [0, 0, 1], maxDepth: 3, flags: [], protectedCells: [],
    veins: [structuredClone(vein)], charges: 2, ready: 0, receipts: {}, ...overrides,
  };
}

function hint(s) {
  const pick = PLAY_ITEMS[s.pick];
  const power = pick?.moveset.includes("pick") ? pick.tier : 0;
  let best = Infinity;
  let result = miss;
  for (const v of s.veins) {
    if (!v.hidden || v.remaining <= 0 || v.zone !== s.zone || v.pos[2] > s.maxDepth) continue;
    if (v.flag && !s.flags.includes(v.flag)) continue;
    if (!(power >= Math.max(v.host, ORES[v.ore]?.tier))) continue;
    // Conservative closed box includes both endpoints and all corner contacts.
    if (s.protectedCells.some(cell => cell.every((n, i) =>
      n >= Math.min(s.origin[i], v.pos[i]) && n <= Math.max(s.origin[i], v.pos[i])))) continue;
    const [x,z,d] = v.pos.map((n,i) => n - s.origin[i]);
    const distance = Math.hypot(x,z,d);
    if (!distance || distance > 16 || distance >= best) continue;
    best = distance;
    const direction = Math.abs(d) > Math.max(Math.abs(x), Math.abs(z)) ? (d > 0 ? "down" : "up")
      : Math.abs(x) >= Math.abs(z) ? (x > 0 ? "east" : "west") : (z > 0 ? "south" : "north");
    result = { direction, band: distance <= 8 ? "near" : "far" };
  }
  return result;
}

// Single synchronous turn represents a serialized transaction. Only req crosses the wire.
function scan(s, req, session = "current") {
  if (!s.member || session !== s.session || s.now >= s.expires) throw Error("session");
  if (Object.keys(req).sort().join() !== "action,tool" || typeof req.tool !== "string" ||
      typeof req.action !== "string" || !/^[a-f0-9]{8}-(?:[a-f0-9]{4}-){3}[a-f0-9]{12}$/.test(req.action))
    throw Error("request");
  const key = JSON.stringify([s.world, s.actor, req.action]);
  const old = s.receipts[key];
  if (old) {
    if (old.tool !== req.tool) throw Error("changed payload");
    return structuredClone(old.result);
  }
  if (s.level < upgrade.level || !s.crafts.includes(upgrade.id) || s.probe !== req.tool) throw Error("locked");
  if (s.now < s.ready) throw Error("cooldown");
  if (s.charges < 1) throw Error("empty");
  const result = hint(s);
  s.receipts[key] = { tool: req.tool, result };
  s.charges--;
  s.ready = s.now + 10;
  return structuredClone(result);
}

test("personal forge milestone and owned probe required even with a borrowed late pick", () => {
  assert.deepEqual([upgrade.station, upgrade.level, upgrade.out], ["forge", 2, "wpn_copper_pick"]);
  for (const patch of [{ level: 1 }, { crafts: [], pick: "wpn_cookie_pick" }, { probe: null }]) {
    const s = realm(patch);
    assert.throws(() => scan(s, request()), /locked/);
    assert.equal(s.charges, 2);
  }
  assert.deepEqual(scan(realm(), request()), hit);
});
