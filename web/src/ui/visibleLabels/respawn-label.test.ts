import assert from "node:assert/strict";import test from "node:test";import {respawnLabel} from "./respawn-label.ts";
test("respawn",()=>{assert.equal(respawnLabel(0),"Respawn ready");assert.equal(respawnLabel(12.2),"Respawn in 13s");assert.equal(respawnLabel(-5),"Respawn ready")});
