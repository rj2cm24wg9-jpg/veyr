import assert from "node:assert/strict";import test from "node:test";import {keyCountLabel} from "./key-count-label.ts";
test("key",()=>{assert.equal(keyCountLabel(0),"No keys");assert.equal(keyCountLabel(1),"1 key");assert.equal(keyCountLabel(2.9),"2 keys")});
