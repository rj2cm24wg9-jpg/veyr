import assert from "node:assert/strict";import test from "node:test";import {forgeLabel} from "./forge-label.ts";
test("forge",()=>{assert.equal(forgeLabel(0),"Forge cold");assert.equal(forgeLabel(900.4),"Forge 900C")});
