# Bram spawn gap (not an audio defect)

In a fresh Single Player world, approach Bram’s Giant Forest arena (overworld x=40, z=114). The encounter does not start. In a Vite debug session with `?bench=1`, after entering play, `__veyr.bossState("bram")` returns null even at the arena; entering it does not trigger boss preload or audio.

`web/src/game/data/bosses.ts:38` defines Bram in the overworld, and `web/src/game/play/bosses/index.ts:6` registers his lazy factory. However, `Game.ts:2312` registers the overworld during initial world setup. In `ensureZone` (`Game.ts:2394`), the `zones.has(z)` guard returns before the boss creation loop (`Game.ts:2468–2478`). Unlike Cookie’s dedicated castle path, overworld setup does not create a boss.

Suggested owner fix: share the per-zone boss initialization between initial overworld setup and lazy zone setup, preserving world flags, restored health and runner/puppet role. Verify that a fresh world spawns one Bram, an already-cleared world does not replay the fight, and local arena entry, enrage and clear produce the intended audio when the boss-hook slice is integrated. This branch does not change spawning.
