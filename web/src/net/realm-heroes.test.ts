import test from "node:test";
import assert from "node:assert/strict";
import { lacksFunction } from "./hero-support.ts";

test("a realm whose database is from before the hero roster is recognised", () => {
  assert.equal(lacksFunction({ code: "PGRST202", message: "Could not find the function public.vm_set_look" }), true);
  assert.equal(lacksFunction({ code: "42883", message: "function vm_set_look does not exist" }), true);
});

test("a realm that knows the function and refuses the made-up character is not mistaken for an old one", () => {
  for (const e of [{ code: "P0001", message: "No such character" }, { code: "" }, new Error("offline"), null, undefined, "x"])
    assert.equal(lacksFunction(e), false);
});
