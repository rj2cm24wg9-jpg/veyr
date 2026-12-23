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

**Known**
- Collider `top` is a world height, so measure it from the ground.
- `claude/w10-terrain-placement` conflicts in `collide.ts` and `homestead-view.ts`; both sides are additive. The mining branch merges cleanly.
- Station geometry and smelting belong to `claude/lucid-einstein-k3vvxz`.

**Browser checks** need a production build on `vite preview`, then `scripts/first-person-building.mjs [--touch]` or `scripts/homestead-interior.mjs [--touch]`. Run one browser at a time: entry takes 70 to 110 s in software rendering. Headless Chromium adds a false mouse jump under pointer lock; the script filters it.
