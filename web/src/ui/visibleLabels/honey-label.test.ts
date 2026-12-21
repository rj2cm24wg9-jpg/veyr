import assert from "node:assert/strict";import test from "node:test";import {honeyLabel} from "./honey-label.ts";
test("honey",()=>{assert.equal(honeyLabel(0),"No honey");assert.equal(honeyLabel(1),"1 jar of honey");assert.equal(honeyLabel(4.9),"4 jars of honey");assert.equal(honeyLabel(-2),"No honey")});
