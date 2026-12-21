import assert from "node:assert/strict";import test from "node:test";import { WATCHTOWER_UPGRADE_COSTS } from "./watchtower-upgrade-costs.ts";
test("watchtower-upgrade-costs",()=>{const r=WATCHTOWER_UPGRADE_COSTS;assert.ok(r.length>=4);for(const x of r){assert.ok(x.id.startsWith("tower_")&&x.tier>=1&&x.materialQty>0&&x.defenceBonus>=0);assert.equal(x.proposal,true)}});
