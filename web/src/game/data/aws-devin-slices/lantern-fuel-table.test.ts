import assert from "node:assert/strict";import test from "node:test";import { LANTERN_FUEL_TABLE } from "./lantern-fuel-table.ts";
test("lantern",()=>{const r=LANTERN_FUEL_TABLE;assert.ok(r.length>=4);for(const x of r){assert.ok(x.id.startsWith("fuel_"));assert.ok(x.burnMinutes>0);assert.ok(x.lightRadius>0);assert.equal(x.proposal,true)}});
