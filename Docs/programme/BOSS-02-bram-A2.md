# BOSS-02 · Bram, Warden of the Giant Forest

Charlie’s 20 Dec 08:56 order places Cookie first, Bram second, Boe fifth, Finlay eleventh, the Grave King fourteenth and Stevie fifteenth. This branch changes Bram alone, without a PR, migration, new progression gate, new asset or reward change. No live verification.

## Bram encounter

The numbers below are **tuning proposals**, not programme-wide balance targets:

- Opening and follow-up maul tells: **0.8 s** and **0.65 s**. Their ground arcs match their hit shapes. Face Bram and block, time the existing parry on impact, or dodge the swing.
- Charge: **0.9 s** lane tell; block or move out of the lane, not parry. Phase-two leap: **0.8 s** tell; the circle stops tracking for the last **0.35 s** of the tell and stays put in flight. Leaving it avoids the slam; the existing **0.9 s** post-slam recovery is the punish window.
- At **50% HP** Bram finishes the current major attack before his existing enrage. One reinforcement wave arrives during the enrage: **one** forest goblin for solo/duo, **two** for a party of three or four. Existing phase-two roots still warn for **1.5 s** before hitting. The existing **20% HP** Heartwood phase remains behind the poise flag.
- Only the zone runner summons and drives the wave. Puppets mirror the keyed mob snapshots. Death, reset and role handoff clear the wave; a promoted runner that received the phase transition does not summon it again.
- The realm still owns Bram’s **600 HP**, the existing per-extra-fighter HP factor (**0.6**, four fighters max) and the existing grant: **Thorn Maul** with Rootbound and **Heartwood**. Ordinary reinforcement defeat uses the existing summoned-mob path, not a new reward.

## Relative difficulty

Comparison is against **Cookie and Boe only**, using checked-in stats, not a playtested ranking of all 15. The shipping web definitions contain six bosses. These existing baseline numbers are context for the proposed tuning, not changes.

| Boss | Solo / four-player HP | Base damage multiplier | First pressure phase; base cadence | Pressure warning / base damage |
| --- | ---: | ---: | --- | --- |
| Cookie | 380 / 1064 | 1.20 | Phase 2; far target every 9 s | 1.5 s / 14 |
| Bram | 600 / 1680 | 1.15 | Phase 2; near target every 10 s | 1.5 s / 16 |
| Boe | 720 / 2016 | 1.25 | Phase 2; all fighters every 8.5 s | 1.35 s / 18 |

The longer tells and single, capped reinforcement wave aim at the space between Cookie’s smaller HP pool and Boe’s heavier, broader pressure; Bram does not exceed Cookie on every damage measure. Compare with matching gear and parties after Cookie’s upgrade before treating the ordering as playtested.

## Assets

No import or Blender edit. Reused [KayKit barbarian](https://drive.google.com/open?id=1F6HW83RQUJ1TQdF-FkecTt8asaQ7uqOu) and [knight animation source](https://drive.google.com/open?id=1QsaEHJT6gu5mcvQTG9Sj8tuNvRVNue3K), both CC0-1.0 (asset register rows 18–19). The existing Gobkit minion models are CC0-1.0 (register rows 269 and 410–412). No Bram-specific skin surfaced in [Character Skins](https://drive.google.com/drive/folders/1DKpjAv4iAYfpPJ_xHULasVF4OkXIF4fr). The catalogue download was truncated; the generic Obsidian Warden was not imported or cleared for use.

## Verification

On base `cb866a3`, Bram was defined and his factory was registered, but the desktop rematch check failed with `AssertionError [ERR_ASSERTION]: Bram is loaded` at `web/scripts/bram-fight.mjs:39:10`. Boot had already registered the overworld, so `ensureZone("over")` returned before reaching the lazy-zone boss creation loop. Boot now calls the same boss creation helper after registering the overworld; the helper retains the existing saved death state, runner/puppet handling, and shared max-HP initialization.

The first working browser captures also exposed a reversed maul cone. The decal's local forward axis is opposite the melee hit test's; Bram now rotates only his maul cone to match the swing, without changing the shared decal code.

Unit coverage drives the boss state machine, including defense metadata, a locked leap target, no overlapping major tell at enrage, one wave at each party size, puppet reconstruction and teardown. TypeScript passed; focused boss suites passed **34/34**, RPC boss-grant checks **13/13**, and the full web suite **1922/1922**. Seed regeneration produced no server diff.

The browser driver uses existing hooks for positioning, a fixed simulation clock, a rematch and a test strike to reach phase two. The rematch uses existing rematch HP scaling rather than the normal 600-HP solo fight. The desktop keyboard and mobile Dodge button each started a real roll before the invulnerability hook was enabled for the remaining captures. This is not evidence of an unaided win or a hosted co-op run.

Both profiles completed without browser errors. Inspected local evidence: desktop opening, follow-up, charge and leap tells in `/home/ubuntu/a2/bram/release/`; mobile tells and wave in `/home/ubuntu/a2/bram/final/`. For the desktop wave, use the earlier `/home/ubuntu/a2/bram/desktop-phase-two-wave.png`: the spawned goblin is visible on the left, though the shrine partly obscures Bram. The final desktop framing was more obstructed. The earlier capture predates the maul-cone correction, which did not change the wave.
