import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { pauseMenuTitle } from "./pauseMenuTitle.ts";

// Pause actions showed Resume, Journal, Characters, and Leave world or
// Save and quit, and hover said nothing. A live session writes where
// you are before that leave. No session has nothing further to write.

test("resume and journal say what they do, for every session", () => {
  for (const online of [null, { solo: true }, { solo: false }]) {
    assert.equal(pauseMenuTitle("resume", online), "Return to play");
    assert.equal(pauseMenuTitle("journal", online), "Open the journal");
  }
});

test("characters returns to the list and says when the place is saved", () => {
  assert.equal(pauseMenuTitle("characters", null), "Return to your characters.");
  assert.equal(pauseMenuTitle("characters", { solo: true }), "Return to your characters. Your place is saved.");
  assert.equal(pauseMenuTitle("characters", { solo: false }), "Return to your characters. Your place is saved.");
});

test("quit names a shared leave, a solo save, or a return with no session", () => {
  assert.equal(
    pauseMenuTitle("quit", { solo: false }),
    "Leave this world and return to your characters. Your place is saved.",
  );
  assert.equal(pauseMenuTitle("quit", { solo: true }), "Save where you are and return to your characters.");
  assert.equal(pauseMenuTitle("quit", null), "Return to your characters.");
});

test("none of the titles say progress is lost", () => {
  for (const action of ["resume", "journal", "characters", "quit"] as const) {
    for (const online of [null, { solo: true }, { solo: false }]) {
      const title = pauseMenuTitle(action, online);
      assert.equal(title.includes("unsaved"), false, title);
      assert.equal(title.includes("lost"), false, title);
      assert.equal(title.includes("delete"), false, title);
    }
  }
});

test("pause buttons use the title helper and keep their handlers and words", () => {
  const src = readFileSync(new URL("../App.tsx", import.meta.url), "utf8");
  const panel = src.slice(src.indexOf("function PausePanel"), src.indexOf("function Party("));
  assert.ok(panel.includes("function PausePanel"), "PausePanel missing");
  assert.ok(src.includes('import { pauseMenuTitle } from "./ui/pauseMenuTitle";'), "pause menu does not use the title helper");
  const buttons = [
    '<button ref={resumeRef} className="vm-mbtn primary" onClick={() => api.press("resume")} title={pauseMenuTitle("resume", hud.online)}>',
    '<button className="vm-mbtn" onClick={() => api.journal()} title={pauseMenuTitle("journal", hud.online)}>',
    '<button className="vm-mbtn" onClick={() => api.toTitle()} title={pauseMenuTitle("characters", hud.online)}>',
    '<button className="vm-mbtn" onClick={() => api.toTitle()} title={pauseMenuTitle("quit", hud.online)}>',
  ];
  for (const button of buttons) {
    assert.equal(panel.split(button).length - 1, 1, `missing or repeated: ${button}`);
  }
  assert.equal(panel.split('pauseMenuTitle("').length - 1, 4, "a pause action has no title, or a title is computed twice");
  assert.ok(panel.includes("\n            Resume\n"), "Resume words changed");
  assert.ok(panel.includes("\n              Journal\n"), "Journal words changed");
  assert.ok(panel.includes("\n            Characters\n"), "Characters words changed");
  assert.ok(
    panel.includes('{hud.online && !hud.online.solo ? "Leave world" : "Save and quit"}'),
    "Leave world / Save and quit words changed",
  );
  assert.equal(panel.includes('onClick={() => api.press("resume")}>'), false, "resume button is still untitled");
  assert.equal(panel.includes('onClick={() => api.journal()}>'), false, "journal button is still untitled");
  assert.equal(panel.includes('onClick={() => api.toTitle()}>'), false, "a toTitle button is still untitled");
});
