# BOSS-02 · Bram, Warden of the Giant Forest

Charlie’s 20 Dec 08:56 order places Cookie first, Bram second, Boe fifth, Finlay eleventh, the Grave King fourteenth and Stevie fifteenth. This branch tunes Bram and adjusts shared short-landscape boss HUD spacing. No new progression gate, asset, migration or reward change. No hosted verification.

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

Existing branch asset notes follow. This rebase required no new asset or Drive download. Reused [KayKit barbarian](https://drive.google.com/open?id=1F6HW83RQUJ1TQdF-FkecTt8asaQ7uqOu) and [knight animation source](https://drive.google.com/open?id=1QsaEHJT6gu5mcvQTG9Sj8tuNvRVNue3K), both CC0-1.0 (asset register rows 18–19). The existing Gobkit minion models are CC0-1.0 (register rows 269 and 410–412). No Bram-specific skin surfaced in [Character Skins](https://drive.google.com/drive/folders/1DKpjAv4iAYfpPJ_xHULasVF4OkXIF4fr). The catalogue download was truncated; the generic Obsidian Warden was not imported or cleared for use.

## Integration on main c002353f

Git recognised the overworld spawn change as already applied by #168. The rebase retained main's Game.ts unchanged. The browser check requires a live Bram inside the shrine ring before calling the rematch hook.

**Story conflict for Muse and Charlie.** Second Bell puts Bram second after Cookie and Stevie fifteenth, final and hardest. The current six-boss quest data still treats both as optional. See `web/src/game/systems/quests.ts:72` and `quests-after-road.test.ts:9–10`. This mechanics branch leaves the existing quest, save and reward IDs intact. Enforcing the fifteen-victory order needs a separate progression change with a legacy-save policy. Cookie's current PR is outside this branch.

The swinging cone points down local −Z while the hit test uses +Z. Only Bram's cone rotates by π. The charge lane now uses the same 1.6 m radius as the active hit test, including the far end of the 11 m run. It previously warned only 1.1 m on either side. Obstacles can stop the charge early. The landing circle still has a 2.8 m radius.

The optional `adds` field of Bram's fight snapshot carries up to two keyed goblin snapshots. A client receiving a pre-wave snapshot removes stale mirrors. A promoted runner keeps the received enrage flag, so retiring the mirrors does not start a second wave. No SQL, hosted migration, reward or character save changes.

## Verification

From `web/`, run Vite locally and use the following for the four captures.

```sh
for profile in desktop mobile; do
  for camera in third first; do
    node scripts/bram-fight.mjs --url http://127.0.0.1:5173/ \
      --profile "$profile" --camera "$camera" --out /tmp/bram
  done
done
```

The harness uses the local solo backend, a fixed simulation clock and the normal camera preference. It reduces the loading buffer and skips intermediate draws on software WebGL, restoring the viewport before the fight and rendering the captures. It checks the opening and follow-up, uses real Space or touch Dodge input, then enables invulnerability and uses a test strike to cross half of rematch health (441/900). This does not prove an unaided win, normal campaign access or hosted co-op. Repeat on two real clients with a runner change, late join, death and reset before multiplayer sign-off.

Local results on Node 24.22.3 and Playwright 1.62.1 with system Chromium 156 (software WebGL, Low quality)

- The full suite passed 7,068 tests with zero skips. It was already running when the charge boundary case was added. The subsequent focused boss and UI run passed 341 tests including all 12 Bram cases. TypeScript, Vite production build and bundle checks passed.
- Inspected opening, follow-up, reinforcement, charge and leap captures at 1280×720 desktop and 844×390 touch, in first and third person. Both inputs started a roll. Homestead now clears the boss bar in short landscape and the solo hint moves off the centre. These spacing rules apply across boss fights.
- The initial wide third-person wave view ran into foliage. Closer recaptures improved the view. A forward keyboard roll can put the camera inside the model, so the desktop first-person follow-up is reframed after the roll check. Shrine columns, rocks, wolves and other tells can still obscure parts of the fight. One additional mobile capture stalled on character selection and completed on a fresh run. Its cause is unknown.

## Integration on main 8de8a49 (22 Dec 2026)

The preserved branch was merged unchanged, then three things were fixed after looking at the captures:

- **Red tells.** The coach line says "Red on the ground is a blow coming", but Bram's warnings were moss green on grass. All of them are now red.
- **Heartwood phase waits its turn.** Crossing 20% HP could wipe a warning already on the ground. Like the 50% change, it now waits for the current attack to finish.
- **Phone boss bar.** The HP readout added to main in eb7df97 ran under the five menu buttons at 844×390. It now ends before them.

Evidence, headless Chromium with software WebGL (counts, never frame rate):

- `MPT-06-BRAM` (new, four real clients on the local realm): pool 1680 equals 1121 left plus 559 server-priced hits, bars 0.0% off, both reinforcements on every client, one client driving them. `MPT-06` (Boe) still passes. The new scenario runs last, and is not in `expected.json`, so its result does not gate CI and it never takes a turn from a gated scenario. It adds about a minute to that job when there is time to start it.
- Natural solo kill, not a rematch: all three phases, reward card, Thorn Maul and Heartwood in the bag, and both still there after a reload with Bram dead.
- Low tier, 844×390, one fixed view of the shrine: 114 calls / 320,929 triangles (all passes) in phase one, 119 / 324,641 with the solo reinforcement. A party of three or four gets a second goblin, about five more calls, which would pass the 120-call limit in that view. Not measured.
