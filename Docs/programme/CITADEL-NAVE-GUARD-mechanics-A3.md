# Citadel Nave Guard — A3

Base: `0dc5edd55ba663520d0974d11dbf07e976c2bb55`. This slice targets only the inner-nave knights `ck3` and `ck4`. Each swaps Cleave for a stationary ward pulse at half health. The outer-nave knights and Bone Gate Watch retain their own behavior.

**Exclusive drop proposal only:** the **Femur Ward Seal**, a commemorative trophy. No item, loot row or progression requirement is added.

## Fight and progression

The two 380 HP knights start with Cleave and Sweep. At or below 190 HP, each independently trades Cleave for **Ward Pulse**. A violet circle warns for 1.4 seconds; the knight stays in place and hits within the drawn 3.7 m radius for 42 raw damage. Step beyond the edge, dodge through the impact, or face the knight to block or parry. Sweep and the normal melee turn limit are unchanged.

No knight opens a gate or is required for arena entry. The Grave Confessor still opens the Bone Gate, and walking from the nave into the Grave King's arena still starts the encounter. Spawns, HP, models, quest rules, and loot are unchanged. Each claim guarantees 50 Crowns; Grave Iron (50%) and Black Iron (40%) roll independently for one each (`web/server/seed.sql:550–552`, `web/server/schema.sql:1713`).

## Merge notes

- **Bone Gate Watch:** read-only merge preview found a conflict in `mobs.ts`. Keep Cleave and Sweep at their original snapshot indices; append both Ward Pulse and Watch Line to the shared knight attack table in one consistent order for runner and peers. Compose both selectors: Ward Pulse replaces Cleave only for `ck3`/`ck4` based on the individual knight's HP, and Watch Line replaces Cleave only for `wk1`/`wk2` based on either sentry's HP. Retain both exact hit checks (circle and line); do not make either rule kind-wide.
- **Other `mobs.ts` conflicts in preview:** Grey Matron, Throne Guard, Armoury Captain, Deserter, Standard Bearer, Redcap, Rocking Horse, Ironclad Warlord, Mire Witch, Grave Confessor, both Tower Necromancers, Flintfang, Kennel Echo, and the older Warlord visual-evidence branch. Preserve their own scope, hit checks, and snapshot ordering. Both Tower Necromancers target `wn1`; choose one, not both.
- **Textually clean previews:** Dirge, Siltbound Lurker, and Waylay also edit `mobs.ts`; keep their opt-ins separate and recheck their combined behavior. B2's standalone elite previews do not edit `mobs.ts`. The Grave King mechanics branch changes the boss, not the nave knights.

## Reproduce

Serve production builds of main and this branch on loopback. From branch `web/`, run `node scripts/citadel-nave-guard-mechanics.mjs --url http://127.0.0.1:PORT/ --out EVIDENCE_DIR`. Use `--baseline` on main and `--mobile` for 844×390 emulated touch; desktop is 1280×720. The probe uses debug placement and damage on a disposable solo character, then walks into the arena with both real knights alive and uses the normal loot claim path. It does not verify the unassisted campaign route, physical mobile, or hosted co-op.

## Verification

Main and branch passed in both viewports: the Grave King woke with both knights still alive. The branch showed Ward Pulse from both wounded knights; the unwounded partner still used an original short tell. At 3.85 m the tested pulse missed, block took 25 damage, and a timed parry and dodge took none. The inspected `*-ward-pulse.png` and `*-grave-king-arena.png` captures show the new warning and unchanged arena intro. Pillars and the nearby Necromancer's cast partly obscure the second knight's warning in the mobile capture.

All eight kills paid 50 Crowns each. Grave Iron dropped on 1/4 main kills and 3/4 branch kills; Black Iron on 2/4 main kills and 1/4 branch kills. These results are consistent with the unchanged per-kill chances above.
