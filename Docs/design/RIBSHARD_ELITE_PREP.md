# Ribshard — Ash Road skeleton baseline

Base: `fd3d55642787dcfcf01a72c11d3dd0fedf89f864` (fresh `origin/main`).

The [Muse tracker saved view](https://app.notion.com/p/43c9e6f3587b8108ab97ff474037ce64) returned 53 rows with no next page. S07 #51 already has `devin-b3-s07`, Q08 #52 remains in Review on Astra's `codex/q08-release-pacing-audit-prep`, and B09 #53 remains Decision needed. Earlier blank rows already have overlapping branches, including B1's W14/W06 and HUD/crafting work. The remote returned no Ribshard branch.

Ribshard is a proposed Ash Road variant, using the shipped Undead Wasteland skeleton `ws1` as the baseline. The audit leaves the actor, spawn key, gates and rewards unchanged.

From `web/` with the production preview running, run `node scripts/ribshard-ash-road.mjs --out <evidence-dir>` and repeat with `--mobile`. Pass `--url` for a different preview port.

The fixture enters solo and positions the player near the authored 150 HP skeleton. It waits for the live windup, then tests a late lateral dodge using Space on desktop and a touchscreen tap on the visible Dodge button on emulated mobile. Both moved 2.78 m through recovery, with no HP loss or browser errors. The earlier desktop back-roll at the start of the tell took 28 damage; the final fixture sets roll direction separately from camera direction and does not press until the tell is underway. Screenshots: `{desktop,mobile}-ribshard-{tell,recovery}.png`.

This verifies the stock attack and tested dodge timing, not a new elite, normal progression access, physical-device input latency, rewards, or multiplayer. A custom variant at `ws1` needs combat-owner agreement; a new authored key would also need synchronized seed and realm data.
