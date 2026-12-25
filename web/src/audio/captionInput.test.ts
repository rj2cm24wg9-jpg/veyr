import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import test from "node:test";

// captions lie over the screen: none of them may take a click or a touch meant for what is under it
test("boss lines and sound captions let input through", () => {
  for (const [file, selector] of [["../ui/dialogue/subtitles.css", ".vm-bossline"], ["./cues.css", ".vm-cues"]]) {
    const css = readFileSync(new URL(file, import.meta.url), "utf8");
    const rule = css.match(new RegExp(`(?:^|\\n)\\${selector} \\{([^}]*)\\}`))?.[1] ?? "";
    assert.match(rule, /pointer-events: none/, selector);
  }
});
