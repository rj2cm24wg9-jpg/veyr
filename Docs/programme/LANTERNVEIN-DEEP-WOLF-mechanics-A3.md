# Lanternvein Deep Wolf — A3 mechanics

Base: `0dc5edd55ba663520d0974d11dbf07e976c2bb55`.

`mn3` is an ordinary **80 HP Black Wolf**, not a registered elite. Its existing spawn is at Lanternvein Mine local `(5, 80)`, in the Dangerous Depths. Promoting the encounter to elite status or changing HP is Charlie's decision, not part of this branch.

## Fight

At 40 HP or less, the wolf replaces Rend on its next attack selection with **Cave Snap**. It crouches over a turquoise cone, tracks for the first 70% of its 1.2 s warning, then commits to a stationary bite. The 2.8 m sector with a 0.8 rad half-angle is also the hit area. A sidestep out of the cone avoids it; the hit uses normal dodge, block and parry. Pounce, Bite, and attacks already in progress are unchanged. No other spawn can select or receive the Cave Snap attack variant; the generic Black Wolf configuration and bestiary entry remain unchanged.

HP, model, spawn, quest credit, rewards, mining progression, and the separate chamber collapse hazard are unchanged.

**Unique drop proposal only:** *Deepfang Keepsake*, a trophy chipped from the wolf's cave-worn fang. No item registration, seed change, or loot row. The existing independent drops are 60% Raw Meat, 25% Hound Hide, and 60% Bone (`web/server/seed.sql:507–509`, rolled per row by `web/server/schema.sql:1713`), plus 34 XP. Even a kill with no item drops is valid.

## Merge notes

- Flintfang touches the same kind but is a different `hw1` Hunting Grounds variant. Keep both key gates, the generic Black Wolf attack list, and the original snapshot indices; Cave Snap appends only to the `mn3` list. Lampsnuffer is a separate preview in the mine's entrance chamber and has no spawn overlap.
- Other elite branches (Deserter/Waylay, Grey Matron, Standard Bearer, Rocking Horse, Redcap, Mire Witch, Warlord, Kennelmaster/Kennel Echo, Armoury Captain, Throne Guard, Grave Confessor, the Tower Necromancers, Bone Gate Watch, Citadel Nave Guard, Dirge, and Siltbound) may touch the same `mobs.ts` imports, attack selection, or hit checks. Resolve by retaining each spawn predicate and exact per-attack geometry. In particular, preserve the keyed attack list in both snapshot encoding and decoding; don't resolve the selector conflict by combining all variants into the generic Black Wolf configuration.

## Reproduction

Run `node scripts/lanternvein-deep-wolf-mechanics.mjs --url http://127.0.0.1:4173/ --out <evidence-dir>` from `web/` against the production preview. Add `--baseline` when serving main and `--mobile` for the 844 × 390 touch viewport (desktop is 1280 × 720). The probe uses debug placement and damage on the real spawn in a disposable solo world; it does not simulate unassisted campaign travel or hosted co-op.
