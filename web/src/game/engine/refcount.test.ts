import assert from "node:assert/strict";
import test from "node:test";
import { acquireRef, releaseRef, zeroAfterUse } from "./refcount.ts";

test("templates are not evictable before their first user", () => {
  assert.equal(zeroAfterUse(new Map(), "loaded"), false);
});

test("a template becomes evictable after its last user releases it", () => {
  const users = new Map<string, number>();
  acquireRef(users, "used");
  acquireRef(users, "used");
  releaseRef(users, "used");
  assert.equal(zeroAfterUse(users, "used"), false);
  releaseRef(users, "used");
  assert.equal(zeroAfterUse(users, "used"), true);
});

test("released template counts do not become negative", () => {
  const users = new Map<string, number>();
  acquireRef(users, "used");
  releaseRef(users, "used");
  releaseRef(users, "used");
  assert.equal(users.get("used"), 0);
});
