import test from "node:test";
import assert from "node:assert/strict";
import { keepStorage } from "./keep-storage.ts";

test("asks to keep storage where that is silent, and never where it prompts or is missing", () => {
  let asked = 0;
  const storage = { persist: async () => (asked++, true) };
  keepStorage({ userAgent: "Mozilla/5.0 (Xbox; Xbox Series X) Edg/120", storage });
  assert.equal(asked, 1);
  keepStorage({ userAgent: "Mozilla/5.0 Gecko/20100101 Firefox/130.0", storage });
  assert.equal(asked, 1);
  keepStorage({ userAgent: "old" });
});
