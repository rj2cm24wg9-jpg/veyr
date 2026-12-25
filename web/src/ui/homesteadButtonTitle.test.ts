import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { homesteadButtonTitle } from "./homesteadButtonTitle.ts";

// The entry, exit-build and chest-close buttons name the action for
// screen readers and say nothing on hover. The title is those same words.

test("homestead button titles match the accessible names", () => {
  assert.equal(homesteadButtonTitle("open"), "Open homestead building");
  assert.equal(homesteadButtonTitle("exit"), "Exit build mode");
  assert.equal(homesteadButtonTitle("close", "Storage chest"), "Close Storage chest");
  assert.equal(homesteadButtonTitle("close", "Barrel"), "Close Barrel");
  assert.equal(homesteadButtonTitle("close", "Strongbox"), "Close Strongbox");
  assert.equal(homesteadButtonTitle("close", "Exit build mode"), "Close Exit build mode");
  assert.equal(homesteadButtonTitle("close", "A: B"), "Close A: B");
});

test("entry, exit and chest close show that title on hover", () => {
  const src = readFileSync(new URL("./Homestead.tsx", import.meta.url), "utf8");
  assert.ok(src.includes('import { homesteadButtonTitle } from "./homesteadButtonTitle";'), "buttons do not use the title helper");
  assert.ok(
    src.includes('aria-label="Open homestead building" title={homesteadButtonTitle("open")}'),
    "entry button has no matching title",
  );
  assert.ok(
    src.includes('aria-label="Exit build mode" title={homesteadButtonTitle("exit")}'),
    "exit button has no matching title",
  );
  assert.ok(
    src.includes('<button ref={closeRef} aria-label={`Close ${chest.name}`} title={homesteadButtonTitle("close", chest.name)}'),
    "chest close button has no matching title",
  );
});
