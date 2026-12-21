import assert from "node:assert/strict";import test from "node:test";import {enemyLevelLabel} from "./enemy-level-label.ts";
test("enemy",()=>{assert.equal(enemyLevelLabel(5,5),"Level 5 foe");assert.equal(enemyLevelLabel(9,5),"Level 9 foe (dangerous)");assert.equal(enemyLevelLabel(2,5),"Level 2 foe (weak)");assert.equal(enemyLevelLabel(0,5),"Level 1 foe (weak)")});
