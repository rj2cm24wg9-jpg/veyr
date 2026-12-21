import assert from "node:assert/strict";import test from "node:test";import {elixirLabel} from "./elixir-label.ts";
test("elixir",()=>{assert.equal(elixirLabel(0),"No elixir active");assert.equal(elixirLabel(45.2),"Elixir 46s left");assert.equal(elixirLabel(-1),"No elixir active")});
