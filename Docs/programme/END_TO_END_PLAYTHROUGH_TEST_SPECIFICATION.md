# End-to-end playthrough test specification

Written 29 November 2026; **V5 (same day):** controls tests follow the V5 input map, boss tests use fight-start levels, performance tests use the benchmark package (`Docs/perf/README.md`), and §13–§14 add audio tests and the evidence rules. **V4** added §6–§12 (systems, combat, bosses, regions, controls, visual, performance, accessibility) with IDs referenced by the backlog. Tests the whole game as a player experiences it, from the title screen to the epilogue and the endgame, solo and in co-op. System-level multiplayer tests stay in `MULTIPLAYER_TEST_SPECIFICATION.md`; this document reuses its harness (MP-T0) and environments (L3 local realm, L4 Supabase test project).

**Two kinds of evidence, never mixed.**

| Kind | What it proves | What it cannot prove |
| --- | --- | --- |
| **Bot playthrough** (Playwright driver with scripted routes and combat) | The campaign can be completed; flags, quests, rewards and saves are correct; no soft locks; timings of the systems | Fun, clarity, difficulty, pacing for a human |
| **Human playthrough** (scripted sessions, observed, with a report form) | Clarity, fun, difficulty, confusion, repetition, bottlenecks | Exhaustive correctness |

A milestone is complete only when both kinds pass. Bot numbers are never presented as player statistics.

## 1. Infrastructure

1. **Campaign driver** (`web/scripts/e2e/`) on top of the MP driver:
   - route files per act (waypoints, interacts, quest steps);
   - a combat routine that locks, rolls on tells and attacks in windows;
   - boss routines per boss;
   - checkpoints after each main quest step.
2. **Checkpoint saves.** A test-only export of the single-player world at each main-quest boundary (`fixtures/e2e/act-*.json`), so later acts can be tested without replaying earlier ones. Realm fixtures likewise for co-op.
3. **Time compression.** Test builds may speed the day clock and node regrowth (never in production builds).
4. **Render-light mode** for multi-client runs (MP-T0).
5. **Report** `e2e-report.json` per run, with per-step:
   - time;
   - deaths;
   - damage taken;
   - XP and level;
   - crowns, items gained and spent;
   - Marks;
   - flags set;
   - errors;
   - the screenshot at each checkpoint.

## 2. Golden paths

### Test A — New solo player (bot + human)

| # | Section | Steps | Must hold (bot) | Human checks |
| --- | --- | --- | --- | --- |
| A1 | First launch | Title → Begin → name → Begin | ≤ 3 taps; control within 90 s on the reference Android (device), any time headless | Did they understand what to press? Time to first movement |
| A2 | Cold open | Fight, roll, fall | Prompts appear once each; the loss is scripted, never a death count | Did they feel danger? Did they think they failed? |
| A3 | First 10 minutes | `q_bell`: Tanic, gather, craft, sheep-pen wolf, Tanic | Quest done ≤ 10 min (bot ≤ 6); level 2; bandages | Did they know what to do next at every moment? |
| A4 | First hour | Mara's forge, goblin camp, Redcap (parry), castle, Cookie | Each new system introduced once; Cookie beaten; `cookie`, `gate` set; reward card; village changes | Parry understood? Was Cookie fun? Moments of confusion |
| A5 | Act II | Harrenvale, Law, `q_oath`, `q_collar`, Kennels, Boe | Flags `kennel_gate`, `boe`; Hound Bell before the fight; family choice possible at the smithy | Did the Kingdom feel different from the forest? |
| A6 | Act III | `q_causeway` bell defence, rot, Keep route, Finlay | `causeway`, `armoury`, `crypt`, `finlay`; Black Knight set; stair opens | Finlay readable? Rite understood without voice? |
| A7 | Act IV | Caldus, naming, towers, Confessor, Citadel, Grave King | `citadel_gate`, `grave_king`; court size reduced by names laid | Did the King feel different from Finlay? |
| A8 | Ending | `q_epilogue` | Village changes match flags; credits; free play resumes; record correct | Did the ending land? |
| A9 | Post-game | One Rematch, one Hunt, the Ossuary Deep's first floor | Each starts and rewards once | Do they want to keep playing? |
| A10 | Full-run invariants | — | No soft lock; no unreachable quest; no lost item; level within the target band at each act; crowns within the band (§4) | — |

### Test B — Returning player (bot)

| # | Steps | Must hold |
| --- | --- | --- |
| B1 | Load each Act checkpoint fixture made with **today's** build (pre-change saves, captured now and kept) | Loads; character, items, quests, flags, Codex intact |
| B2 | Resume, complete the next quest step, receive the reward | Reward granted once |
| B3 | Close the tab mid-fight; reopen | Position at the last save; nothing duplicated; boss state correct |
| B4 | Save to file, load on a fresh browser profile | Identical progression |
| B5 | Same character online on a second device (after MP-40) | Marks and Disciplines identical |

### Test C — Two-player co-op campaign (bot on L3 and L4; human on phones)

| # | Steps | Must hold |
| --- | --- | --- |
| C1 | A creates a world, B joins by link | Both in Hearthfen; both get their own cold open |
| C2 | Play Acts I–IV together, both on the main quest | Each player's quest steps advance from party kills (MP-15); every boss scales to n = 2 (MP-30); both receive boss rewards once; world flags shared |
| C3 | One player does a side story alone while the other explores another zone | Two runners; no cross-zone interference |
| C4 | One player is downed in each boss fight and revived once | Revive rules (MP design §6) |
| C5 | Epilogue | Both see the ending; both get the epilogue reward |

### Test D — Four-player co-op campaign

As C, with four players, plus:

| # | Steps | Must hold |
| --- | --- | --- |
| D1 | Scaled bosses | n = 4 multipliers; co-op mechanics appear |
| D2 | A full party wipe at Finlay | Fight resets with `fight + 1`; nobody loses items; party returns to the arena gate |
| D3 | One player disconnects in the Grave King fight and returns | Eligibility and scaling unchanged; health shown correctly within 2 s |
| D4 | A fifth friend tries to join | Refused clearly |
| D5 | After the campaign, all leave and two return a day later (clock advanced in test) | World intact; epilogue state intact |

### Test E — Mixed progression

| # | Steps | Must hold |
| --- | --- | --- |
| E1 | A level-20 character who has finished the campaign in world X invites a new level-1 character into world Y (fresh) | World Y's progression is its own; the veteran can help; the new player's quests advance from their own participation |
| E2 | The veteran fights Cookie again in world Y | Boss reward: uniques not duplicated (soulbound); XP and crowns per the rules; scaling by party size only, not by gear |
| E3 | The new player joins the veteran's finished world X | Gates open (world flags) but the new player's quests start at `q_bell`; offers and objectives make sense; no soft lock (e.g. `q_cookie` with Cookie already dead completes on reaching the arena) |
| E4 | Difficulty fairness | The new player is not one-shot by n = 2 scaled foes in Act I (damage multiplier 1.10 on a level-1 health pool); time to kill acceptable |

### Test F — Failure and recovery

| # | Steps | Must hold |
| --- | --- | --- |
| F1 | Die in each act (solo) | Wake rules; no item loss in Adventure |
| F2 | Wipe a boss twice in co-op | Reset each time; no reward |
| F3 | Network loss during: a craft, a shop purchase, a quest hand-in, a boss kill | Each completes exactly once or not at all; UI tells the player |
| F4 | Database RPC failure (local realm fault injection: 10% of calls fail) | Retries idempotent; no duplicates; plain messages |
| F5 | A quest condition becomes impossible (e.g. the Kennelmaster already dead in the world before the quest step) | Step completes, never blocks |
| F6 | Leave the world in the middle of an interior; return | Placed at the zone's door |
| F7 | Browser storage cleared (solo) | Clear warning; save-to-file restores |

## 3. Recording template (per run)

Each human playthrough uses this form. Each bot run fills the measurable fields.

| Field | Content |
| --- | --- |
| Build, date, device, browser | — |
| Tester profile | New to Veyrmarch / returning / co-op group size |
| Per step | Actions taken; objective understood (Y/N); time; deaths; difficulty (1–5); fun (1–5); confusion notes; repetition notes |
| Rewards | What was gained; was it worth it (1–5) |
| Bottlenecks | Where they stalled and why |
| Bugs | Description, steps, severity |
| Quote | One sentence in the tester's words |

## 4. Acceptance bands (starting targets, to be revised from the first human sessions)

| Measure | Band |
| --- | --- |
| Taps to first control | ≤ 3 |
| Main path completion (human, first time) | 6–8 h |
| Level at each act end (main path + stories) | I: 5–6 · II: 10–12 · III: 14–16 · IV: 19–21 |
| Crowns unspent at epilogue | ≤ 3,000 |
| Boss attempts (human, first time) | Cookie 1–3 · Boe 2–4 · Finlay 3–6 · Grave King 3–6 |
| Soft locks | 0 |
| Lost or duplicated items | 0 |
| Human "did not know what to do next" moments per act | ≤ 2 |

## 5. Milestones that require human playtests

| Milestone | Who | Sessions |
| --- | --- | --- |
| After the new opening (A1–A4) | 3 new players + Charlie | 1 each |
| After the combat rebuild (CB-01..CB-08) | 3 players | Act I + Cookie twice |
| After each boss rebuild or co-op mechanic | 2 solo + 1 party of 3–4 | 1 each |
| After the ending and epilogue | 2 players who finished the campaign | 1 |
| Before calling the game complete | 2 solo full runs + 1 two-player + 1 four-player full run | Full |

## 6. Combat tests (V4)

| ID | Test | Bot (pass criteria) | Human |
| --- | --- | --- | --- |
| CT-01 | Swept hit accuracy | Scripted swings at foes placed at reach −0.2, reach, reach +0.3 m and outside the arc: hits only where the blade capsule intersects; 0 false hits in 200 swings per family | — |
| CT-02 | Marker agreement | For every attack clip, damage frame ∈ `active` window; trail ∈ `trail` window; logged per frame | — |
| CT-03 | Family identity | Per family: chain length, stamina per attack, reach, recovery match the data; special works (riposte ×2, quickstep i-frames, cleave vs shield, slam stagger ring, brace counter, hyper-armour) | Three testers name the family from play alone (blindfolded weapon choice) |
| CT-04 | Parry and riposte | Parry inside 0.22 s → no damage, stagger 1.3 s, riposte window 0.8 s; outside → normal block | "Parry feels learnable" ≥ 4/5 |
| CT-05 | Poise and guard break | Poise values; stagger at 0; refill after 3 s; guard break at 0 stamina | — |
| CT-06 | Finishers | Only on staggered humanoids < 30%; invulnerable during; never on bosses | — |
| CT-07 | Weapon swap | 0.3 s; cancellable into roll after 0.15 s; state saved | — |
| CT-08 | Hit-stop/shake by family | Values per family; settings respected | Feel ≥ 4/5 for each family |
| CT-09 | Solo regression | Every boss and the Act I packs: solo time to kill and damage taken within ±10% of the pre-change baseline unless the task intends a change | — |

## 7. Boss tests (V4)

For each boss: **BT-<boss>-01..06**, where `<boss>` is one of `COOKIE`, `BOE`, `FINLAY` or `GRAVEKING`. For example, BT-GRAVEKING-04 is the Grave King solo kill.

| Step | Pass criteria |
| --- | --- |
| 01 Tells | Every attack in the boss table (gameplay design §13.6; numbers from `data/bossTables.ts`) shows its pose and plays its sound; tell duration ≥ table minimum (frame log) |
| 02 Phases | Phase changes at the specified health; arena changes happen (Finlay floor, Cookie perch, Grave King ward) |
| 03 Counters | The scripted counter for each attack works (dodge, parry, mechanic); weak points apply their multiplier |
| 04 Solo kill | The bot kills the boss solo at the **fight-start level of the typical profile** (quest map §5.1: Cookie L3, Boe L8, Finlay L11, Grave King L16) in ≤ 3 attempts with the scripted routine. A second run at the main-path 50% level (L2 / L7 / L11 / L15) must win within 6 attempts |
| 05 Co-op | n = 2 and n = 4 bots: mechanics appear, scaling applied, rewards once each |
| 06a Per-phase checks | Phase health thresholds, attack mix, tell durations, damage ± 8%, exploit watchdogs and (Grave King) the roll-call cap table — all as listed in gameplay design §13.6 |
| 06 Defeat and world change | Defeat sequence plays; reward card; world changes visible on return to the hub (screenshots) |

**Human checks per boss:** distinct from the others (≥ 4/5 for the Grave King vs Finlay, asked directly); attempts within the E2E bands; "I understood why I died" ≥ 4/5.

## 8. Region and progression tests (V4)

| ID | Test | Pass criteria |
| --- | --- | --- |
| RT-01..09 | One per region | Signature mechanic works and teaches itself (human); its three exceptional places are reachable and hinted; rewards granted once |
| PM-01 | Progression milestones | Levels at act ends inside the reconciled bands (quest map §5.1), from the E2E bot logs; `sim/campaign` output in CI agrees with bot logs within 10% |
| PM-02 | No main-quest lock | A main-path-only bot never sees "Reach level N" and is never refused a main quest |
| PM-03 | Uniques stay relevant | Reforging each unique through each tier works; reforged damage equals the tier's best |
| PM-04 | Crafting and equipment | Every recipe craftable with materials obtainable in or before its act; every material has a consumer (static check over data) |
| PM-06 | Existing saves | Every E2E-02 fixture loads after each progression change. XP, level, crowns and quest state are unchanged on load. No change ever lowers stored XP (a fixture diff over `vm_characters.xp`) |
| PM-07 | Co-op progression | In 2- and 4-player bot runs, every member is within one level of the solo profile with the same kill share at each act end (after MP-12) |
| RT-10 | Story content without proposals | Campaign bot with every `veyrmarch.ff.lore_*` and `gk_lore` flag off: no string from the gameplay design §9A proposal list appears (UI text capture); every quest and boss completes |
| PM-05 | Economy | Unspent crowns ≤ 3,000 at the epilogue in the all-content bot run; no act ends with < 30% of the act's shop wish-list affordable |

## 9. Controls tests (V4)

| ID | Test | Pass criteria |
| --- | --- | --- |
| CL-01 | First movement | Time from page load to the first movement input accepted; ≤ 3 taps; measured headless (taps) and on devices (time) |
| CL-02 | Touch multi-touch | Playwright touch: move + camera + attack + roll simultaneously (4 touches) all register; no stuck stick |
| CL-03 | Touch layout | Every control reachable and ≥ 44 px at 390×844 and 844×390; no overlap with HUD (bounding-box check) |
| CL-04 | Gamepad | Standard mapping: every action and every menu reachable; focus visible; tested with a real pad on desktop and on Android Chrome |
| CL-05 | Keyboard/mouse | Every action; rebinding persists |
| CL-06 | Lock switching | Mouse wheel and Z/X (keyboard), a right-stick flick (pad) and a swipe on the lock button (touch) select the nearest foe in that direction, within 16 m |
| CL-07 | Binding conflicts | A static test over the action map (IN-01): no two actions share a primary binding in the same context; no browser-reserved key is bound; every action has a binding on all three devices |
| CL-08 | Combat-safe interact | With `combatT > 0`, a tap on interact next to an NPC does not open a dialogue; a 0.35 s hold does; revive and loot still work on a tap |
| CL-09 | Pointer lock | On desktop, a click captures the pointer, the mouse turns the camera, LMB attacks; Esc releases. Without pointer lock, MMB-drag looks and LMB never turns the camera |
| CL-10 | Classic controls | "Classic controls" restores the pre-V5 pad layout (A dodge, X attack); a one-time card explains the change |
| CL-11 | Simultaneous inputs | Block + attack, roll during a charge, sprint + light, and pad + keyboard together behave as specified in gameplay design §13.2 |

## 10. Visual regression and screenshots (V4)

| ID | Test | Pass criteria |
| --- | --- | --- |
| VR-01 | Benchmark views (`Docs/perf/README.md` §4, §7) | For every graphics PR: before/after screenshots at Low and High, 844×390 and 1280×720, attached; owner or reviewer approves |
| VR-02 | UI screens | Every screen at 390×844, 844×390, 1280×720, 1920×1080; pixel diff against the approved set with 2% tolerance; intentional changes re-approved |
| VR-04 | Low tier looks intentional | Owner + two testers rate the Low screenshots of views 1–6 ≥ 3/5 against today's Low (graphics spec §4.5) |
| VR-03 | Readability | Player silhouette check at 844×390 Low (owner review); boss tells visible at Low (frame captures) |

## 11. Performance tests (V4)

| ID | Test | Pass criteria |
| --- | --- | --- |
| PF-01 | Counts (HEADLESS or DESKTOP) | Cold runs of all twelve views within the per-pass tier budgets (graphics spec §4.3), with the per-pass method of `Docs/perf/README.md` §3. Counts only |
| PF-02 | Device frame times | Reference phones, each scene, 60 s: p95 ≤ 33.3 ms at the phone tiers; desktop p95 ≤ 16.7 ms at High |
| PF-03 | Memory and zone lifecycle | The disposal run (`Docs/perf/README.md` §5): textures and geometries ≤ cold × 1.2; zero leaked non-adjacent-zone resources; shared resources intact; JS heap growth < 10% over 30 min |
| PF-04 | Thermal | 30 min traversal unplugged on each phone at Low and Medium (README §6): no crash; p95 over the last 5 min within 20% of the first 5; record whether the auto step-down fired |
| PF-05 | Load | Download before title ≤ 600 kB gzip; first playable ≤ 20 s on 4G (device) |
| PF-06 | Shader compile | Programs after a cold start in Hearthfen ≤ 28 / 44 / 52 (Low / Medium / High, graphics spec §4.3); no `customProgramCacheKey` contains a number (PERF-04 unit test); no frame > 100 ms on first entry to a zone (DEVICE) |
| PF-07 | Long session | 2 hours of mixed play (bot traversal plus combat) at Low: heap growth < 15%, no crash, no texture growth beyond PF-03's bound (HEADLESS for counts; DEVICE for stability) |

## 12. Accessibility tests (V4)

| ID | Test | Pass criteria |
| --- | --- | --- |
| AX-01 | Contrast and text | axe-core on menus clean; text ≥ 4.5:1; text-size option scales HUD |
| AX-02 | Colour independence | Every tell and status has a shape and a sound (checklist per foe and boss) |
| AX-03 | Motion | Reduced-motion and camera-shake 0% honoured everywhere |
| AX-04 | Subtitles | Every boss and story line subtitled |
| AX-05 | Story difficulty | Story setting reduces damage taken by 35% and lengthens tells by 20% (unit + bot) |

## 13. Audio and haptics tests (V5)

| ID | Test | Pass criteria |
| --- | --- | --- |
| AU-T1 | Tell sounds | Every foe and boss attack in the tables has a distinct cue that starts within 50 ms of the tell (event log) |
| AU-T2 | Footsteps by surface | Every surface returned by `surfaceAt` in every zone plays its footstep set; steps line up with `clips.json` `step` markers ± 1 frame |
| AU-T3 | Impacts by material | Flesh, bone, wood, metal, shield and toy each have a set; the right set plays for each foe family |
| AU-T4 | Mix | Dialogue is never masked: music and effects duck by ≥ 6 dB during lines; no clipping (peak meter) in a 10-minute combat capture |
| AU-T5 | Haptics | Pad rumble and phone vibration fire on parry, heavy hit and being hit; the setting turns them off |
| AU-H | Human | "I could tell what attacked me from sound alone" ≥ 4/5 in the boss sessions |

## 14. Evidence rules (V5)

1. **Automated evidence** proves correctness and repeatability: unit, harness, bot and count results. **Human evidence** proves enjoyment, clarity and feel: ratings, attempts and comments. A report **never** merges the two in one score. Each gate lists both separately.
2. **Labels.** Every performance figure is labelled SIM, HEADLESS, DESKTOP or DEVICE (`Docs/perf/README.md` §1).
3. **Screenshots** use the fixed views, tiers, viewports and determinism rules in `Docs/perf/README.md` §4 and §7. Any other screenshot is illustrative only.
4. **Party sizes.** Every multiplayer-affecting test runs at n = 1, 2, 3 and 4, with solo as the control (MP design §13.3).
5. **Missing evidence** is written `not run`. It is never left blank, and never estimated.
