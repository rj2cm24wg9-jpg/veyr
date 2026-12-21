import assert from "node:assert/strict";
import test from "node:test";
import { W10_PLACEMENT_LIMITS } from "./w10-placement-limits.ts";
test("w10-placement-limits proposal shape", () => { const r = W10_PLACEMENT_LIMITS; assert.equal(r.proposal,true);assert.ok(r.maxFillPerAction>0);assert.ok(r.maxHeightDelta>0);assert.ok(r.protectedRadius>0);assert.ok(r.cooldownSeconds>=0) });
