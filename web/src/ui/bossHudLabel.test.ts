import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { test } from "node:test";

test("boss health bar announces its name and current/max health with a visible readout", () => {
  const app = readFileSync(new URL("../App.tsx", import.meta.url), "utf8");
  const css = readFileSync(new URL("../styles.css", import.meta.url), "utf8");

  assert.ok(app.includes('className="vm-boss-bar"'), "boss bar is missing");
  assert.ok(app.includes('role="progressbar"'), "boss bar is not exposed as a progress bar");
  assert.ok(
    app.includes('aria-label={`${hud.boss.name}, health ${hud.boss.hp} of ${hud.boss.max}`}'),
    "boss bar label does not include its name and current/max health",
  );
  assert.ok(
    app.includes('<span className="vm-boss-hp">{hud.boss.hp} / {hud.boss.max} HP</span>'),
    "boss health has no visible numeric readout",
  );
  assert.match(css, /\.vm-boss-meter\s*\{[^}]*display:\s*flex/s, "health readout does not share the bar row");
  assert.match(css, /\.vm-boss-hp\s*\{[^}]*white-space:\s*nowrap/s, "health readout can wrap into the bar");
});
