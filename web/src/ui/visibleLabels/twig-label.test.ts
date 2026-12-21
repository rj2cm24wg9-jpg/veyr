import assert from "node:assert/strict";import test from "node:test";import {twigLabel} from "./twig-label.ts";
test("twig-label",()=>{assert.equal(twigLabel(0),"No twigs");assert.equal(twigLabel(1),"1 twig");assert.equal(twigLabel(3.9),"3 twigs");assert.equal(twigLabel(-1),"No twigs")});
