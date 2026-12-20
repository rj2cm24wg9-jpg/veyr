import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";

// Dialogue types out two characters at a time, so a screen reader
// only ever saw a mutating fragment of the line. The paragraph now
// carries the full line as its label and hides the typewriter span;
// the box itself is a named dialog.
// App.tsx is JSX, so pin the labels in source.
test("talk dialogue announces the full line, not the typewriter fragment", () => {
  const src = readFileSync(new URL("../App.tsx", import.meta.url), "utf8");
  assert.ok(
    src.includes('role="dialog" aria-label={t.name ? `Talking with ${t.name}` : "Conversation"}'),
    "talk box is not a named dialog",
  );
  assert.ok(
    src.includes('<p role="img" aria-label={t.text}><span aria-hidden="true">{t.text.slice(0, shown)}</span></p>'),
    "dialogue paragraph label has no role, so the full line is ignored",
  );
});
