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

// measured at 1280x720 with every size at its largest: any taller and the line lies over health, stamina and food
test("on Xbox the boss line is kept short: speaker on the first row, tight rows, nearly the full width", () => {
  const css = readFileSync(new URL("../ui/dialogue/subtitles.css", import.meta.url), "utf8");
  const xbox = (sel: string) => css.match(new RegExp(`\\nhtml\\[data-platform="xbox"\\] #root ${sel.replaceAll(".", "\\.")} \\{([^}]*)\\}`))?.[1] ?? "";
  assert.match(xbox(".vm-bossline"), /left: 3%; right: 3%;/);
  assert.match(xbox(".vm-bossline p"), /max-width: none;.*line-height: 1\.2;/);
  assert.match(xbox(".vm-bossline b"), /display: inline;/);
});
