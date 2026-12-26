---
name: playwright-gameplay-test
description: Use when the web game of Veyrmarch, the reference for the Godot port, has to be seen running - a picture of a place, a person, a fight or a screen to put beside the Godot one, or how something behaves - or when one of its browser check scripts under web/scripts fails. To see the Godot game, use the skill godot.
---

# The web game in a browser: the reference

Use it to see what the Godot game has to match. Stand in the same place at the same hour in both and compare the two pictures.

The game is a canvas, so tests drive it through the debug hook `window.__veyr` and the shared harness
`web/scripts/lib/harness.mjs`, not by clicking pixels.

## Run the game

```sh
cd web && npm ci && npm run build
npx vite preview --host 127.0.0.1 --port 4173 --strictPort &      # stop it afterwards: kill that pid only
```

## Pick the smallest check that proves your change

| Change | Command (from `web/`) | Time here |
| --- | --- | --- |
| Anything: does the world still load cleanly? | `node scripts/e2e/smoke.mjs --out /tmp/smoke` | a few minutes |
| Core loop: save, restore, combat, bag | `node scripts/smoke.mjs --url http://127.0.0.1:4173/ --out /tmp/s` | about 25 minutes |
| HUD boxes at four screen sizes | `node scripts/ui-layout.mjs --url http://127.0.0.1:4173/ --out /tmp/ui` | minutes |
| Death and respawn screen | `node scripts/death-screen.mjs --url ... --out ...` | minutes |
| Multiplayer, four clients | `npm run mp` | about 10 minutes, flaky under load |
| Whole campaign | `npm run e2e:bot` | long |

CI runs the full list in `.github/workflows/ci.yml`; run locally only what your change touches.

## Write a check

```js
// web/scripts/my-check.mjs      node scripts/my-check.mjs --url http://127.0.0.1:4173/ --out /tmp/my
import { mkdirSync } from "node:fs";
import { arg, open } from "./lib/harness.mjs";

const out = arg("out", "/tmp/my"); mkdirSync(out, { recursive: true });
const h = await open({ url: arg("url", "http://127.0.0.1:4173/"), width: 1280, height: 720, quality: "low" });
let failed = 0;
const check = (ok, what) => { console.log((ok ? "ok   " : "FAIL ") + what); if (!ok) failed++; };
try {
  await h.enter("Tester");                               // title, Single Player, new character, into the world
  const s = await h.V("state");                          // h.V(name, ...args) calls window.__veyr[name](...args)
  check(s.mode === "play", `in play (${s.mode})`);
  await h.V("teleport", s.x + 20, s.z);                  // move without walking
  await h.settle(8);                                     // wait for 8 rendered frames, never a fixed sleep
  const t = await h.V("state");
  check(Math.abs(t.x - (s.x + 20)) < 1, `the player moved (${s.x.toFixed(1)} to ${t.x.toFixed(1)})`);
  check(await h.page.evaluate(() => !!document.querySelector("canvas")?.width), "the world canvas is there");
  await h.page.screenshot({ path: `${out}/after.png` });
  check(h.errors.length === 0, `no page errors (${h.errors.slice(0, 3).join(" | ")})`);
} finally { await h.browser.close(); }
process.exit(failed ? 1 : 0);
```

Useful hook calls: `state`, `teleport(x, z, zone)`, `press(name)`, `mobs`, `god(true)`,
`takeBlow(damage, cause)`, `seed(n)` for repeatable combat. Read the list at `window.__veyr = {` in
`web/src/game/Game.ts` before inventing one.

## Rules

- **Wait on state, not on time.** Software rendering here is many times slower than a real GPU; a fixed
  `waitForTimeout` that passes on your machine fails in CI. Use `h.settle(n)` or
  `page.waitForFunction(() => window.__veyr.state().mode === "play")`.
- **Click buttons through the DOM** (`tap` from the harness, or `h.click("^Play$")`): Playwright's own
  click waits for frames the game cannot spare.
- **A failing check is information.** Find out whether the game or the script is wrong. Fix the script
  only when the game's behaviour is the intended one (for example a renamed button), and say so in the
  commit. Never delete a check, loosen its threshold or skip a step to get a pass.
- **Screenshots are evidence.** Attach one for any visual change; look at it yourself first.
- Headless numbers are counts only; see `performance-profiling`.

## Looking around by hand

The `playwright` MCP server (`browser_navigate`, `browser_evaluate`, `browser_take_screenshot`,
`browser_console_messages`) is the quick way to poke at a running preview:
`browser_evaluate` with `() => window.__veyr.state()` tells you where you are.
