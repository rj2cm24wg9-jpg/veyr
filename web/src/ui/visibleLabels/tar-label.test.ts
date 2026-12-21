import assert from "node:assert/strict";import test from "node:test";import {tarLabel} from "./tar-label.ts";
test("tar-label",()=>{assert.equal(tarLabel(0),"No tar");assert.equal(tarLabel(1),"1 pot of tar");assert.equal(tarLabel(3.9),"3 pots of tar");assert.equal(tarLabel(-1),"No tar")});
