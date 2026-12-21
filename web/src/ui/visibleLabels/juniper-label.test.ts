import assert from "node:assert/strict";import test from "node:test";import {juniperLabel} from "./juniper-label.ts";
test("juniper-label",()=>{assert.equal(juniperLabel(0),"No junipers");assert.equal(juniperLabel(1),"1 juniper");assert.equal(juniperLabel(3.9),"3 junipers");assert.equal(juniperLabel(-1),"No junipers")});
