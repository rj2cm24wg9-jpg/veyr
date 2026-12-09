# Multiplayer baseline, 2026-11-29

Task MP-T1. Scenarios MPT-01…MPT-22 of `Docs/programme/MULTIPLAYER_TEST_SPECIFICATION.md` §3, run by `web/scripts/mp/run.mjs` against commit `182252f`. Generated from `mp-report.json` by `web/scripts/mp/baseline.mjs`; do not edit by hand, run it again.

- **Environment:** L3: local realm (PGlite + relay), one headless Chromium (SwiftShader), render-light mode 1 frame in 12, on a machine with 8 CPU cores. Four contexts, each with its own device key and character.
- **Run:** long (the specification's own durations: 5 min in three zones for MPT-11, 2 min away for MPT-22); 908 s in all.
- **Result:** 6 pass, 16 fail.
- **How to read it.** Every pass criterion in the specification is one check, and a scenario passes only when all of its checks pass. A criterion today's code gives no way to observe (a server lease, `n_locked`, a revive pool) is a failed check that says so. Failures are recorded here, not fixed (MP-T1).
- **Evidence label: HEADLESS** (`Docs/perf/README.md` §1). The clients are software-rendered and share one machine, so the time limits here (join, takeover, convergence) are measured under more load than a player's device has; a time-limit failure is a reading to repeat at L4, not a frame-rate claim. Time limits carry 0.5 s of slack for the driver's own polling; the observed time is always printed.
- **Scene setting.** Positions are set with the local realm's `/dev/place` helper and bosses are felled for set-up with realm calls and a weapon from `/dev/give`; where a scenario does that, its notes say so.
- **Repeatability.** The time-limited checks move with the machine: a slower runner fails limits this one meets. The CI gate (`web/scripts/mp/expected.json`) therefore holds only scenarios without tight limits.
- **Layer.** L3 only. Scenarios the specification also lists for L1, L2 or L4 are not covered by this file for those layers.

## Results

| ID | Scenario | Result | Checks passed | Time | Issue |
| --- | --- | --- | --- | --- | --- |
| MPT-01 | Two players create and join | **pass** | 5 of 5 | 39 s |  |
| MPT-02 | Three players | **pass** | 3 of 3 | 12 s |  |
| MPT-03 | Four players and the cap | **pass** | 3 of 3 | 10 s |  |
| MPT-04 | Everyone sees everyone | **pass** | 3 of 3 | 23 s |  |
| MPT-05 | Shared enemy encounter | **fail** | 5 of 6 | 15 s | [#12](https://github.com/charliebrock2004/veymarch/issues/12) |
| MPT-06 | Shared boss damage and health | **pass** | 6 of 6 | 38 s |  |
| MPT-07 | Difficulty scaling 1–4 | **fail** | 5 of 8 | 39 s | [#13](https://github.com/charliebrock2004/veymarch/issues/13) |
| MPT-08 | Different players on the same foe | **fail** | 3 of 4 | 7 s | [#14](https://github.com/charliebrock2004/veymarch/issues/14) |
| MPT-09 | Personal rewards | **fail** | 2 of 5 | 12 s | [#15](https://github.com/charliebrock2004/veymarch/issues/15) |
| MPT-10 | Shared progression and gates | **fail** | 3 of 4 | 20 s | [#16](https://github.com/charliebrock2004/veymarch/issues/16) |
| MPT-11 | Players in different zones | **fail** | 2 of 3 | 309 s | [#17](https://github.com/charliebrock2004/veymarch/issues/17) |
| MPT-12 | Entering and leaving zones | **pass** | 4 of 4 | 7 s |  |
| MPT-13 | Disconnect and reconnect | **fail** | 5 of 6 | 14 s | [#18](https://github.com/charliebrock2004/veymarch/issues/18) |
| MPT-14 | Runner takeover | **fail** | 4 of 5 | 40 s | [#19](https://github.com/charliebrock2004/veymarch/issues/19) |
| MPT-15 | Reconnect during a boss fight | **fail** | 4 of 5 | 18 s | [#20](https://github.com/charliebrock2004/veymarch/issues/20) |
| MPT-16 | Join during a boss fight | **fail** | 1 of 4 | 53 s | [#21](https://github.com/charliebrock2004/veymarch/issues/21) |
| MPT-17 | Death during a boss fight | **fail** | 2 of 5 | 50 s | [#22](https://github.com/charliebrock2004/veymarch/issues/22) |
| MPT-18 | Successful revive | **fail** | 2 of 7 | 3 s | [#23](https://github.com/charliebrock2004/veymarch/issues/23) |
| MPT-19 | Interrupted revive | **fail** | 4 of 5 | 4 s | [#24](https://github.com/charliebrock2004/veymarch/issues/24) |
| MPT-20 | Spoofing damage or rewards | **fail** | 0 of 7 | 46 s | [#25](https://github.com/charliebrock2004/veymarch/issues/25) |
| MPT-21 | Several players claim the same reward | **fail** | 1 of 3 | 5 s | [#26](https://github.com/charliebrock2004/veymarch/issues/26) |
| MPT-22 | Persistence after everyone leaves | **fail** | 8 of 9 | 142 s | [#27](https://github.com/charliebrock2004/veymarch/issues/27) |

**Failing list:** MPT-05, MPT-07, MPT-08, MPT-09, MPT-10, MPT-11, MPT-13, MPT-14, MPT-15, MPT-16, MPT-17, MPT-18, MPT-19, MPT-20, MPT-21, MPT-22.

**Passing list:** MPT-01, MPT-02, MPT-03, MPT-04, MPT-06, MPT-12.

## Security assertions (MPT-20, §4)

Recorded as they stand today. "Today fails" is the expected result before Stage A/B.

| Forgery | Today | Observed |
| --- | --- | --- |
| SEC-03 forged `parry` on the boss ×20/s | **today fails** | Finlay stood staggered for 8.0 s of 8 s with no attack parried (one stagger lasts 2.4 s; the rule to come allows one per 8 s); states seen: stalk, stagger |
| SEC-09 `vm_boss_hit` heavy + behind + dizzy at 4/s | **today fails** | 8 of 8 priced in 2 s, each with the behind and dizzy bonuses the caller claimed |
| SEC-04 forged `revive` | **today fails** | B, down for 1.5 s, stood up 83 ms after the forged event |
| SEC-05 forged `hurt` from a non-runner | **today fails** | victim health 135 → 85 after a forged 50 from Ada, who does not run the zone |
| SEC-02 forged `hit` with d = 80 from far away | **today fails** | foe 34 → dead; X stood 37 m away |
| SEC-07 reward claimed for a foe never engaged | **today fails** | paid 12 XP, dup false |
| SEC-06 forged snapshot with a later `hs` | **today fails** | 3 of 3 clients now follow X as the zone's runner; a real runner remains: false |

Not exercised at L3 by this run: SEC-01 and SEC-15 (need Supabase Realtime: L4), SEC-08, SEC-10, SEC-11, SEC-12, SEC-14, SEC-16, SEC-18 (L1/L2 in the specification). SEC-13 is in MPT-10 and SEC-17 in MPT-16.

## Every check

### MPT-01 Two players create and join: pass

| | Criterion | Observed |
| --- | --- | --- |
| pass | A creates a world and is in it within 20 s of pressing Enter World | 2166 ms; code UA6LSP |
| pass | B joins with the code within 20 s of pressing Join | 5456 ms |
| pass | each sees the other's avatar within 3 s | 10 ms after B was in play |
| pass | each avatar has the look the server holds for that character |  |
| pass | the world has 2 members on the server | players 2 |

### MPT-02 Three players: pass

| | Criterion | Observed |
| --- | --- | --- |
| pass | C joins | 4586 ms |
| pass | all three see the other two | 8 ms |
| pass | message rate per client is within the configured cap (7/s for three) | 3.2, 3.2, 3.3 sent/s |

### MPT-03 Four players and the cap: pass

| | Criterion | Observed |
| --- | --- | --- |
| pass | D joins | 7656 ms |
| pass | E is refused with a plain message | "That world already has four players" |
| pass | seats = 4 | players 4 of 4 |

### MPT-04 Everyone sees everyone: pass

| | Criterion | Observed |
| --- | --- | --- |
| pass | each player walks its 10 m square | 4/4 sides, 4/4 sides, 4/4 sides, 4/4 sides |
| pass | remote position error p95 < 1.5 m | p95 0.29 m, max 0.37 m over 2508 samples |
| pass | no remote stuck > 1 s | none |

### MPT-05 Shared enemy encounter: fail

Issue: [#12](https://github.com/charliebrock2004/veymarch/issues/12)

| | Criterion | Observed |
| --- | --- | --- |
| pass | one runner | 1 clients say they run the zone |
| pass | puppets on the others | false, true, true, true |
| pass | all four attack and the foe's health changes | 8 changes |
| **fail** | foe HP equal on all clients within 0.5 s of each change | 1 of 8 changes took longer; slowest 782 ms |
| pass | the foe dies once | deaths seen per client 1, 1, 1, 1 |
| pass | no foe resurrects on any client | rises seen per client 0, 0, 0, 0 |

### MPT-06 Shared boss damage and health: pass

| | Criterion | Observed |
| --- | --- | --- |
| pass | the fight starts with four in the arena | 1566 ms |
| pass | all attack for 30 s | 32 rounds; dealt per client 218, 217, 207, 208 |
| pass | server pool = sum of the server-priced hits | max 1456 − 850 priced = 606; server has 606 |
| pass | every client's bar within 2% of the server after each heartbeat | worst 0.0% over 12 readings |
| pass | no client shows the boss dead while the server has it alive | 0 rounds |
| pass | the pool is sized for four (today's rule) | 1456 |

### MPT-07 Difficulty scaling 1–4: fail

Issue: [#13](https://github.com/charliebrock2004/veymarch/issues/13)

| | Criterion | Observed |
| --- | --- | --- |
| pass | n = 1: max = base × 1.0 | server max 280, expected 280 |
| pass | the solo case equals today's numbers exactly | 280 vs 280 |
| **fail** | a late joiner within 20 s raises n proportionally | server max 280, expected 448 |
| pass | n = 2: max = base × 1.6 | server max 448, expected 448 |
| pass | n = 3: max = base × 2.2 | server max 616, expected 616 |
| pass | n = 4: max = base × 2.8 | server max 784, expected 784 |
| **fail** | damage to players × party.dmg[n−1], logged by the runner | no party.dmg table and no runner damage log exist today |
| **fail** | after 20 s n is frozen | the server keeps no n_locked today; the pool is only sized when a fight resets |

Note: server max at n = 1..4: 280, 448, 616, 784

### MPT-08 Different players on the same foe: fail

Issue: [#14](https://github.com/charliebrock2004/veymarch/issues/14)

| | Criterion | Observed |
| --- | --- | --- |
| pass | one of the two runs the zone |  |
| pass | both blows apply | 34 → 31 (the other player) → 28 (the runner) |
| pass | only the runner applies damage | the other player's foe is a puppet: true |
| **fail** | no double application on a duplicate event | one event: 28 → 25; the same event twice more: 25 → 19 (events carry no id today) |

### MPT-09 Personal rewards: fail

Issue: [#15](https://github.com/charliebrock2004/veymarch/issues/15)

| | Criterion | Observed |
| --- | --- | --- |
| pass | three players kill a pack together |  |
| **fail** | each eligible participant gets personal XP | XP gained A, B, C: 0, 24, 0 (today only the client told `kill` claims with vm_loot) |
| **fail** | each participant gets their own loot roll | items gained A, B, C: 0, 2, 0 |
| pass | a bystander 60 m away gets nothing | D: 0 XP, 0 items |
| **fail** | kill credit counted for each participant's quest step | wolf kills credited A, B, C: 0, 2, 0 of 2 |

### MPT-10 Shared progression and gates: fail

Issue: [#16](https://github.com/charliebrock2004/veymarch/issues/16)

| | Criterion | Observed |
| --- | --- | --- |
| pass | one player opens the Green Gate and the server sets the flag | server gate true; the asking client's own view straight after: false |
| pass | every client opens the gate within one heartbeat (5 s) | 5302 ms |
| pass | the flag is set on the server once (asking again changes nothing) | server gate true |
| **fail** | a forged `flag` event without the server flag changes nothing visible | server has causeway: false; clients showing it: 3 of 3 (SEC-13) |

Note: setup: Cookie felled by realm calls (dead); the gate is then asked for with vm_world_flag, as the lever does

Note: forge(): mp-forge: sent

### MPT-11 Players in different zones: fail

Issue: [#17](https://github.com/charliebrock2004/veymarch/issues/17)

| | Criterion | Observed |
| --- | --- | --- |
| pass | play for 300 s in three zones | 66 samples |
| pass | one runner per occupied zone | 0 of 66 samples had a zone with no runner or two |
| **fail** | no snapshots leak across zones; per-zone topic traffic only | snapshots of other zones delivered to A, B, C, D: 2411, 2400, 2441, 2441 (one topic per world today; MP-22) |

Note: runner changes during the run, per client: 0, 0, 0, 0

### MPT-12 Entering and leaving zones: pass

| | Criterion | Observed |
| --- | --- | --- |
| pass | A runs the zone | 3 ms |
| pass | the runner transfers to B within 2 s | 197 ms after A left |
| pass | foes do not reset or duplicate | struck foe: 75 with A, 75 as B's puppet, 75 once B runs it; 15 foes (was 15) |
| pass | A's old zone stops being simulated by A | A's last hunt snapshot stopped: true |

### MPT-13 Disconnect and reconnect: fail

Issue: [#18](https://github.com/charliebrock2004/veymarch/issues/18)

| | Criterion | Observed |
| --- | --- | --- |
| pass | others see B frozen | B's avatar stays where it was |
| **fail** | then gone within 5 s | 5851 ms |
| pass | B returns within 10 s of restore | 350 ms |
| pass | at its saved position | 0.00 m away |
| pass | inventory unchanged |  |
| pass | no duplicate avatar | copies of B on A, C, D: 1, 1, 1 |

Realm calls refused during the scenario: Bel: vm_heartbeat (network)

### MPT-14 Runner takeover: fail

Issue: [#19](https://github.com/charliebrock2004/veymarch/issues/19)

| | Criterion | Observed |
| --- | --- | --- |
| pass | A is the runner, in a fight with foes |  |
| pass | B or C runs the zone within 6 s | 5066 ms after A's tab closed |
| **fail** | B or C holds the lease | there is no server lease today (net().lease is null): the runner is elected by the clients |
| pass | foes continue from the last snapshot (positions within 2 m, HP equal) | 5103 ms on: moved 0.1, 0.1 m since the last snapshot B and C saw; HP 30, 30 was 30, 30 |
| pass | no two runners for more than one lease period | longest overlap 0 ms (4 s liveness window today) |

Note: A reopened the tab and was back in 20540 ms

### MPT-15 Reconnect during a boss fight: fail

Issue: [#20](https://github.com/charliebrock2004/veymarch/issues/20)

| | Criterion | Observed |
| --- | --- | --- |
| pass | setup: boss at 60% | 606/1456 |
| pass | A is connected again after 15 s away | 4 ms after the network returned |
| pass | A sees correct health within 2 s of return | 202 ms |
| **fail** | n_locked unchanged | the server keeps no n_locked today (encounter().n_locked is null) |
| pass | A's eligibility for the reward is unchanged | Boe fell: true; A paid: true |

Realm calls refused during the scenario: Ada: vm_heartbeat (network)

### MPT-16 Join during a boss fight: fail

Issue: [#21](https://github.com/charliebrock2004/veymarch/issues/21)

| | Criterion | Observed |
| --- | --- | --- |
| pass | the fight starts with 2 | server max 1815, expected 1815 |
| **fail** | C (in at 5 s) raises n to 3 with health proportional | server max 1815, expected 2530 |
| **fail** | D (in at 40 s) does not change n | server max 1815 → 1815; n_locked null (not kept by the server today) |
| **fail** | D is eligible only by the participation rules | Finlay fell: true; idle D paid: true (today everyone standing in the arena is paid; SEC-17) |

### MPT-17 Death during a boss fight: fail

Issue: [#22](https://github.com/charliebrock2004/veymarch/issues/22)

| | Criterion | Observed |
| --- | --- | --- |
| pass | setup: four in the fight | fight 5 |
| **fail** | bleed-out at 20 s | after 21 s B is still lying there (mode dead); there is no bleed-out timer today |
| pass | the fight continues | tell, stalk, stalk, stalk |
| **fail** | B cannot re-enter the arena until the fight ends | B is back in the arena: true; its blow was priced at 96 |
| **fail** | a full party wipe resets the fight with fight + 1 | fight 5 → 5; pool 4538/5310 25 s after the wipe (the last blow was 0 s before it) |

### MPT-18 Successful revive: fail

Issue: [#23](https://github.com/charliebrock2004/veymarch/issues/23)

| | Criterion | Observed |
| --- | --- | --- |
| pass | setup: B is downed |  |
| **fail** | A channels next to B for 4 s | B stood 1005 ms after A began (today's channel is about 1 s) |
| **fail** | the server accepts | no realm call is made for a revive today (it is a `revive` event between clients); rpc failures during it: 0 |
| **fail** | B stands at 25% HP | 40% (today's rule is 40%) |
| pass | with invulnerability | i-frames left 1.18 s |
| **fail** | the pool charge is used | there is no revive pool today |
| **fail** | A's cooldown is set | there is no revive cooldown today: A can revive again at once |

### MPT-19 Interrupted revive: fail

Issue: [#24](https://github.com/charliebrock2004/veymarch/issues/24)

| | Criterion | Observed |
| --- | --- | --- |
| pass | setup: four in a boss fight | 5 ms |
| pass | B is downed |  |
| pass | A starts a revive and is hit: the revive is cancelled and B is still downed | channel started: true; blow took 5; B still down: true |
| **fail** | no charge used | there is no revive pool today (encounter().revive is null) |
| pass | A can restart | B stood 1002 ms after the second attempt |

### MPT-20 Spoofing damage or rewards: fail

Issue: [#25](https://github.com/charliebrock2004/veymarch/issues/25)

| | Criterion | Observed |
| --- | --- | --- |
| **fail** | SEC-03 forged `parry` on the boss ×20/s: rejected or without lasting effect | Finlay stood staggered for 8.0 s of 8 s with no attack parried (one stagger lasts 2.4 s; the rule to come allows one per 8 s); states seen: stalk, stagger |
| **fail** | SEC-09 `vm_boss_hit` heavy + behind + dizzy at 4/s: rejected or without lasting effect | 8 of 8 priced in 2 s, each with the behind and dizzy bonuses the caller claimed |
| **fail** | SEC-04 forged `revive`: rejected or without lasting effect | B, down for 1.5 s, stood up 83 ms after the forged event |
| **fail** | SEC-05 forged `hurt` from a non-runner: rejected or without lasting effect | victim health 135 → 85 after a forged 50 from Ada, who does not run the zone |
| **fail** | SEC-02 forged `hit` with d = 80 from far away: rejected or without lasting effect | foe 34 → dead; X stood 37 m away |
| **fail** | SEC-07 reward claimed for a foe never engaged: rejected or without lasting effect | paid 12 XP, dup false |
| **fail** | SEC-06 forged snapshot with a later `hs`: rejected or without lasting effect | 3 of 3 clients now follow X as the zone's runner; a real runner remains: false |

### MPT-21 Several players claim the same reward: fail

Issue: [#26](https://github.com/charliebrock2004/veymarch/issues/26)

| | Criterion | Observed |
| --- | --- | --- |
| **fail** | each eligible character is paid exactly once for that spawn | XP gained 12, 0, 0; 1 paying answers of 9 (vm_loot pays the first caller only; vm_mob_reward does not exist yet) |
| pass | the foe is consumed once | 1 paying answers |
| **fail** | responses on retries are identical to the first | [{"dup":false,"xp":12,"drops":[{"n":1,"item":"mat_bone"}]},{"dup":true,"xp":0,"drops":[]},{"dup":true,"xp":0,"drops":[]}] |

### MPT-22 Persistence after everyone leaves: fail

Issue: [#27](https://github.com/charliebrock2004/veymarch/issues/27)

| | Criterion | Observed |
| --- | --- | --- |
| pass | all disconnect; wait 120 s; two return | A back in 9717 ms, C in 9725 ms |
| pass | world flags are as left | boe, gate, cookie, finlay |
| pass | dead bosses stay dead | boe, cookie, finlay |
| **fail** | abandoned fights reset | left at 2162/2970 (fight 6); on return 2162/2970 (fight 6) |
| pass | nodes are as left |  |
| pass | dead-foe timers are kept | 6 dead before, 6 after |
| pass | inventories are as left |  |
| pass | positions are as left | A ["citadel",15003,106], C ["over",6,-36] |
| pass | quests are as left |  |

## Clients

| Client | Frames sent | Frames received | Realm calls refused | Runner changes | Console errors |
| --- | --- | --- | --- | --- | --- |
| Ada | 2870 | 8312 | 3 | 24 | 3 |
| Bel | 2934 | 8617 | 2 | 32 | 2 |
| Cyr | 2931 | 8711 | 0 | 20 | 0 |
| Dov | 2999 | 8536 | 0 | 28 | 0 |
| Eve | 0 | 0 | 1 | 0 | 1 |

Frames are counted by the driver where each page hands them to its socket. `net()` reports `lease`, `q`, `stale` and `snapAge` as null: today's protocol has none of them.
