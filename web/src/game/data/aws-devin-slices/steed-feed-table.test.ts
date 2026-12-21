import assert from "node:assert/strict";import test from "node:test";import { STEED_FEED_TABLE } from "./steed-feed-table.ts";
test("steed-feed-table",()=>{const r=STEED_FEED_TABLE;assert.ok(r.length>=4);for(const x of r){assert.ok(x.id.startsWith("feed_")&&x.staminaRestore>0&&x.costQty>0);assert.equal(x.proposal,true)}});
