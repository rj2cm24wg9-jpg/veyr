import assert from "node:assert/strict";import test from "node:test";import {aggroLabel} from "./aggro-label.ts";
test("aggro",()=>{assert.equal(aggroLabel(0),"");assert.equal(aggroLabel(1),"1 enemy hunting you");assert.equal(aggroLabel(3.7),"3 enemies hunting you");assert.equal(aggroLabel(-1),"")});
