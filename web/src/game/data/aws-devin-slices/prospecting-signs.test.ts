import assert from "node:assert/strict";import test from "node:test";import { PROSPECTING_SIGNS } from "./prospecting-signs.ts";
test("prospecting",()=>{const r=PROSPECTING_SIGNS;assert.ok(r.length>=4);for(const x of r){assert.ok(x.id.startsWith("sign_"));assert.ok(x.name.length>0);assert.ok(x.reliability>0&&x.reliability<=1);assert.equal(x.proposal,true)}});
