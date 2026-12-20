# East-Tower Necromancer — A3

Base: `0dc5edd55ba663520d0974d11dbf07e976c2bb55`. This slice is scoped to the shipped Wasteland spawn `wn1`. The 260 HP, model, spawn, quest credit, gates and loot stay unchanged.

**Exclusive drop proposal only:** the **East-Tower Reliquary**, a non-power trophy. No item, loot row or progression requirement is added.

## Fight and progression

Above 130 HP, `wn1` keeps Claw and green Soulfire. At half HP or below, the next ranged attack selection swaps Soulfire for **Cinder Pyre**, an orange circle with a 1.4 s tell. The circle locks onto a spot early in the cast; its 3.8 m radius is also the damage boundary, without the generic circle's extra padding. Its raw damage stays at 36. Step outside, dodge, face the caster and block, or time the existing parry. Claw is still available in both phases.

Other necromancers, including `wn2`, `wn3` and `cn1`, still use Claw and Soulfire at all HP. The existing `wn1` kill counts as one of the two necromancers needed for **Silence the towers**. Only the Grave Confessor (`wgc`) unlocks `citadel_gate`.

Seeded loot is unchanged: 60 Crowns and three Grave Dust are guaranteed; one Greater Draught and one Ember Shard each have a 30% chance (`web/server/seed.sql:546–549`). The loot RPC rolls each row (`web/server/schema.sql:1713`); either optional drop may vary independently.

## Branch integration

The new attack is appended to the necromancer attack list, preserving the existing snapshot indices. Older clients do not recognize the new index. When merging Redcap, keep its custom picker and indicator changes. When merging Mire Witch, Warlord or Confessor, retain separate phase eligibility and exact hit boundaries for each attack. Preserve the `wn1` check alongside spawn-specific predicates such as Beacon Deserter, Waylay and Armoury Captain. Ashglass is a separate opt-in arena; do not reuse its key, arena or loot path.

## Reproduce

Serve main and branch builds on loopback. From the branch's `web/`, run `node scripts/east-tower-necromancer-mechanics.mjs --url http://127.0.0.1:PORT/ --out EVIDENCE_DIR`. Use `--baseline` for main and repeat each with `--mobile`; use `--dpr 0.55` for software rendering. The probe sets the quest step in a disposable solo save, then uses debug placement and damage for the real spawns, real defence inputs, and normal loot and quest advancement. It does not prove an unassisted campaign run, physical mobile or hosted play.

## Verification

All four Playwright runs passed. Each `wn1` kill gave 60 Crowns and three Grave Dust and advanced **Silence the towers** to 1/2. In all runs, half-health `wn2` still used Soulfire, and killing it advanced the objective to **Open the bone gate** without opening the gate.

| Build | Viewport | Optional Greater Draught | Optional Ember Shard |
| --- | --- | ---: | ---: |
| Main | Desktop, 1280×720 | 0 | 1 |
| Main | Emulated touch, 844×390 | 0 | 1 |
| Branch | Desktop, 1280×720 | 0 | 0 |
| Branch | Emulated touch, 844×390 | 0 | 0 |

An earlier passing branch mobile run also awarded the Greater Draught. These are individual rolls, not estimates of the seeded chances.

Both branch runs took 0 damage on a sidestep, 22 on block, 0 on parry and 0 on dodge. The `*-half-hp-warning.png` and `*-loot-and-credit.png` captures show the phase comparison and quest credit. The existing flat ground decal can be partly occluded by uneven terrain, visible at the near edge of the desktop warning capture.

TypeScript passed. The full suite passed 1,928 tests; the focused rules suite passed three. The production build succeeded and seed regeneration left no tracked server changes.
