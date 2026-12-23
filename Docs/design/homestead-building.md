# Homestead building: handover

Branches: `claude/first-person-building` (done, no PR: slots are full) and `claude/homestead-interior` on top of it.

**Where things are** (`web/`)
- Rules, costs, snapping: `src/game/systems/homestead.ts`. Site, footprint and sight-line rules: `systems/build-site.ts`.
- Meshes, colliders, ghost: `src/game/world/homestead-view.ts`. Panel: `src/ui/Homestead.tsx`. Mouse and touch: `src/ui/Controls.tsx`.
- Rooms (roof and walls), bed and chest prompts: `systems/home-interior.ts`. Sleeping: `src/net/homestead-rest.ts`.
- Save: `src/net/homestead-save.ts` writes `homestead.<character>` in `vm_solo_meta`. Single player only; a shared homestead needs a database change that is not approved.
- `Game.ts`: `updateBuild`, `build`, `changePlot`, and the homestead block of `nearestInteract`.
- Quintain: rules in `systems/quintain.ts`, moving arm and bag in `world/quintain-view.ts`, `updateQuintains` in `Game.ts`. Branch `claude/homestead-quintain`, on top of the interior. A shared realm would need `vm_home_piece_defs` reseeded, which is not approved.
- Watchfire: rules in `systems/raid.ts` (waves, pay, the night it belongs to), the rest under "the watchfire" in `Game.ts`. Opt-in, never offline, never destructive, as the roadmap asks. It does not settle B08: shared raids, damage and repair, and offline rules are still open. A raid under way is not saved, so a reload puts the fire out unpaid. Branch `claude/homestead-watchfire`, on top of the quintain.
- Raid balance (`claude/homestead-raid-balance`): judged by `scripts/homestead-raid-fight.mjs`, which fights in fixed steps of game time. Health left by a player who never rolls: level 1, stone knife 53%; level 3, copper sword 58 to 89%; level 6, iron sword and 8 defence 50 to 59%; level 14, steel sword and 30 defence 63 to 66%. Standing still is death in the first wave. The way round walls is `systems/raid-route.ts` (a half-metre grid 24 m each way); `wallBetween` in `homestead.ts` stops blows, fences excepted. Four raiders in view add 12 draws on Low.
- Gate (`claude/homestead-gate`): piece `gate`, saved with `open: true` on the piece while it stands open; plots saved before it read as they were. `collisionOf` says what of a piece is solid now; the leaves are `world/gate-view.ts`. Raiders with no other way in go to a shut gate and strike it (`batterGates` in `Game.ts`, `RAID.gate` blows); it is forced open, not damaged, so B08's damage and repair question stays open. Drawn in code from the palisade's logs: Drive's castle doors carry no recorded licence and are castle-sized, and the four CC0 palisade gates looked at were a garden gate, a mislabelled platform, two posts with a gap, and wrought iron.
- Archery target (`claude/homestead-archery`): piece `archery_target`; rules in `systems/archery-target.ts` (rings, drop, waver, ends), arrows in `world/archery-target-view.ts`, joined to the bow by `shootAtTarget` in `Game.ts`, which only answers when the shot struck no foe. A shot in the field is unchanged: the drop is for targets only. The best end and farthest gold are `at6` in the codex; an end under way is not saved. Adds one draw for the target and one while arrows stand.
- Bench wheel (`claude/homestead-tool-care`): no new piece; `world/bench-wheel-view.ts` stands a wheel on every `bench`. Rules in `systems/tool-care.ts`: an axe takes 40, 70 or 100 strokes (tier under 4, 4 to 6, 7 up) to go from keen to blunt and is worn from half way; keen is 0.8 of the old stroke time, worn is the old time, blunt is bare hands'. Kept by kind of axe as `edge` in the codex. While the axe needs it the bench has two ends, the wheel and the clear end for crafting. Payment is the `mend` action in `homestead-save.ts`. Picks are left alone (mining's lane), and online realms have no wear. Adds one draw for all wheels.

**Known**
- Collider `top` is a world height, so measure it from the ground.
- `claude/w10-terrain-placement` conflicts in `collide.ts` and `homestead-view.ts`; both sides are additive. The mining branch merges cleanly.
- Station geometry and smelting belong to `claude/lucid-einstein-k3vvxz`.

**Browser checks** need a production build on `vite preview`, then `scripts/first-person-building.mjs [--touch]` or `scripts/homestead-interior.mjs [--touch]`. Run one browser at a time: entry takes 70 to 110 s in software rendering. Headless Chromium adds a false mouse jump under pointer lock; the script filters it.
