# S04 · Dungeon routes — shipped castle baseline

[S04 #47](https://app.notion.com/p/43c9e6f3587b8116ad5fdf7d1c1f10d0) follows B08 #46. It is Queued with no agent or branch listed, needs S03 and the W08 pilot, and asks for a handcrafted puzzle route, checkpoint and return shortcut, plus optional-seed gate validation. No prior S04 branch was found. S03 has a separate `codex/s03-first-boss-pilot-prep` branch; the W08 pilot is on `devin-b3-w08`. Neither is pulled into this baseline.

Fresh main base: `0dc5edd55ba663520d0974d11dbf07e976c2bb55`. This audit uses the shipped Cookie's Castle route without editing gameplay, bosses, gates, or dungeon geometry. It does not add procedural routes.

From `web/` with a production preview running, use `node scripts/s04-dungeon-route-audit.mjs --out <evidence-dir>` and repeat with `--mobile`. Pass `--url` for a non-default port.

The fixture supplies a Stone Knife, uses waypoints to start each local check, and walks into the slab with the same keyboard input on both layouts. It heaves the brass weight with **E** on desktop and a pointer event on **Heave the weight** in the emulated touch layout. Both runs stopped at z=57.13 before the slab. The sixth heave opened it, and the same walk reached z=59.33 on desktop and z=60.03 on mobile, beyond the slab at z=58.

After a fixture-induced death, both runs chose Wake, returned outside the castle door, and found the slab still open when re-entering the same solo world. Both attempted the return portal from its waypoint before the boss flag was set and received “It will not open.” Browser console and page errors were empty in both runs.

This does not cover crafting, a continuous walk through the dungeon, authentic mobile movement, a full browser reload, fighting Cookie, or using the unlocked shortcut. S03 and the W08 pilot remain prerequisites for new route work. No optional seed was tested: first define the protected quest geometry, checkpoint and gate invariants for the optional-route generator, then test generated layouts against them.
