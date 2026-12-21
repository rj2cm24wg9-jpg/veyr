import assert from "node:assert/strict";import test from "node:test";import {partyMemberLabel} from "./party-member-label.ts";
test("party",()=>{assert.equal(partyMemberLabel("Bram",50,100),"Bram — 50%");assert.equal(partyMemberLabel("Bram",0,100),"Bram — Down");assert.equal(partyMemberLabel("Bram",100,100),"Bram — 100%");assert.equal(partyMemberLabel("",50,100),"")});
