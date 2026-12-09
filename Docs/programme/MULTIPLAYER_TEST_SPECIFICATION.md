# Multiplayer test specification

Written 29 November 2026; revised the same day (SEC-15..18, campaign tests). **V4:** every Gate scenario is mapped to the authority matrix in the design §12. A test may only assert what that matrix says the current stage enforces. For example, before Stage C no test may claim that player health or boss damage to players is authoritative. E2E co-op campaign tests are in `END_TO_END_PLAYTHROUGH_TEST_SPECIFICATION.md` §§4–12. Covers the design in `Docs/design/MULTIPLAYER_AND_COOP_DIFFICULTY_DESIGN.md` and the MP-* backlog tasks. **Multiplayer is not production-ready until every test marked Gate in this document passes in the required environments, and the soak report is accepted by the owner.**

## 1. What exists today

| Asset | What it covers | Gap |
| --- | --- | --- |
| `web/server/rpc.test.mjs` (26 tests, PGlite) | Server rules: join, 4-seat cap, gathering/crafting/loot checks, boss pool and one-time rewards, boss scaling at 1, 2 and 4 fighters, doors, quests, shops, caches, flags, migration of an old database | No 3-fighter scaling case; no client; no realtime; no security forgery tests of the event layer |
| `web/server/dev-server.mjs` | PGlite + WebSocket relay that mimics broadcast and presence, `/dev/give`, a position helper | The relay does not model Supabase quotas, private channels or latency |
| `web/scripts/*.mjs` | Single-client harnesses | No multi-client script is committed |
| KNOWN_ISSUES MP-1 | A two-browser run in October | Not reproducible from the repository |

## 2. Test layers

| Layer | Tool | Environment | When | Purpose |
| --- | --- | --- | --- | --- |
| L1 Server unit | `node --test` on PGlite | In process | Every PR (CI) | SQL rules, rewards, scaling, revive, migrations |
| L2 Protocol | Node tests driving `Room` with a fake channel and fake clock | In process | Every PR (CI) | Election, leases, sequence numbers, stale-event rejection, receiver rules |
| L3 Multi-client local | Playwright, one browser, **N independent contexts**, against `npm run realm` (`?realm=local`) | CI runner | Every PR touching `net/`, `server/`, `play/`, `Game.ts` multiplayer paths; nightly otherwise | End-to-end scenarios with real game clients |
| L4 Supabase integration | Same Playwright scenarios with `?realm=supabase` and a **separate Supabase test project** (URL and key from CI secrets) | Test project only | Nightly and before each release | Real Realtime, quotas, private channels, latency |
| L5 Soak | L4 with four contexts for ≥ 60 min, plus two real phones for at least 20 of those minutes | Test project | Before release and after any netcode change | Stability, rates, persistence |
| L6 Human playtest | Charlie and friends on phones, scripted checklist | Test project, then production after release | Each multiplayer milestone | Feel and difficulty |

**Rules.** Never run L3–L5 against the production database. The test project is seeded from `schema.sql` + `seed.sql` and reset by a script before each run (`web/scripts/mp/reset-test-project.mjs`, which refuses to run if the URL matches the production project ref stored in `vm_config` of the prod DB or in an env guard).

### 2.1 Harness requirements (task MP-T0)

1. A test-only **render-light mode**: `?test=1&render=min` skips post-processing, uses the Low tier, and draws at 5 fps. Simulation and networking still run every frame. Four SwiftShader contexts otherwise starve the runner.
2. `window.__veyr` test hooks (several exist: `state`, `perf`, zone loading, boss read). Add:
   - `net()`: room status, runner, lease, peers with `q`, message counters in and out, dropped stale messages, last snapshot age;
   - `encounter(id)`: the server boss JSON, `n_locked`, revive pool;
   - `forge(ev)`: **only in test builds**, injects a raw event for security tests;
   - `teleport(x, z)` (local realm only, through the existing position helper).
3. A driver library `web/scripts/mp/driver.mjs`:
   - `newPlayer(name)` creates a context, a device key and a character, and enters a world;
   - `walkTo(x, z)`, `attack(kind)`, `parry()`, `down()`, `revive(target)`, `disconnect()`, `reconnect()`;
   - each step polls game state with timeouts and does not rely on frame timing (WEB-5).
4. Every run writes `mp-report.json`: scenario, pass/fail, timings, message counters per client, RPC failures, runner changes, console errors.

## 3. Scenarios

**Notation.** "Gate" means the test is required for multiplayer production readiness. Env: L3 = local realm; L4 = Supabase test project. Where a scenario depends on a feature not yet built, it is marked with that task and must exist (failing) before the feature is merged.

| ID | Scenario | Setup | Steps | Pass criteria | Env | Gate |
| --- | --- | --- | --- | --- | --- | --- |
| MPT-01 | Two players create and join | Fresh world | A creates the world, reads the code; B joins with it | Both in the world within 20 s; each sees the other's avatar with the right look within 3 s; `vm_world_json.members` = 2 | L3, L4 | Gate |
| MPT-02 | Three players | MPT-01 world | C joins | All three see the other two; message rate per client ≤ the configured cap | L3, L4 | Gate |
| MPT-03 | Four players and the cap | MPT-02 | D joins; E tries | D in; E refused with a plain message; seats = 4 | L3, L4 | Gate |
| MPT-04 | Everyone sees everyone | Four in Hearthfen | Each walks a 10 m square | Each client's remote position error < 1.5 m (p95) against the sender's own log, measured at matching sender time; no remote stuck > 1 s | L3, L4 | Gate |
| MPT-05 | Shared enemy encounter | Four near a wolf pack | All attack | One runner; puppets on the others; foe HP equal on all clients within 0.5 s of each change; the foe dies once; no foe resurrects on any client | L3, L4 | Gate |
| MPT-06 | Shared boss damage and health | Boe arena, four players | All attack for 30 s | Server pool = sum of the server-priced hits; every client's bar within 2% of the server after each heartbeat; no client shows the boss dead while the server has it alive | L3, L4 | Gate |
| MPT-07 | Difficulty scaling 1–4 | For n = 1, 2, 3, 4 in turn | n players enter the arena; intro | `max = base × party.hp[n−1]` for each n; damage to players × `party.dmg[n−1]` (logged by the runner); the solo case equals today's numbers exactly; late joiner within 20 s raises n proportionally; after 20 s n is frozen | L1, L3 | Gate |
| MPT-08 | Different players on the same foe | Two players, one foe | Alternate blows | Both blows apply; only the runner applies damage; no double application on retry or duplicate event | L2, L3 | Gate |
| MPT-09 | Personal rewards | Three players kill a pack together (MP-12) | Each claims | Each eligible participant gets personal XP per `xp_split` and their own loot roll; a bystander 60 m away gets nothing; kill credit counted for each participant's quest step | L1, L3 | Gate |
| MPT-10 | Shared progression and gates | Four players | One opens the Green Gate (via the quest) | The flag is set on the server once; every client opens the gate within one heartbeat; a forged `flag` event without the server flag changes nothing visible (after MP-05) | L3, L4 | Gate |
| MPT-11 | Players in different zones | A in Hearthfen, B in the Kingdom, C and D in the Kennels | Play for 5 min | One runner per occupied zone; no snapshots leak across zones; per-zone topic traffic only (after MP-22) | L3, L4 | Gate |
| MPT-12 | Entering and leaving zones | Two players | A runs a zone; B enters, A leaves | Runner transfers to B within 2 s; foes do not reset or duplicate; A's old zone stops being simulated | L3, L4 | Gate |
| MPT-13 | Disconnect and reconnect | Four players | Kill B's network for 10 s, restore | Others see B frozen, then gone within 5 s; B returns within 10 s of restore at its saved position; inventory unchanged; no duplicate avatar | L3, L4 | Gate |
| MPT-14 | Runner takeover | Runner A in a fight with foes | Close A's tab | B or C holds the lease within 6 s; foes continue from the last snapshot (positions within 2 m, HP equal); no two runners for more than one lease period | L2, L3, L4 | Gate |
| MPT-15 | Reconnect during a boss fight | Boss at 60% | A drops for 15 s, returns | A sees correct health within 2 s of return; A's eligibility for the reward is unchanged; `n_locked` unchanged | L3, L4 | Gate |
| MPT-16 | Join during a boss fight | Fight started 5 s ago with 2 | C walks in at 5 s; D at 40 s | C raises n to 3 with health proportional; D does not change n; D is eligible only by the participation rules | L3 | Gate |
| MPT-17 | Death during a boss fight | Four players | B is downed and not revived | Bleed-out at 20 s; B cannot re-enter the arena until the fight ends; the fight continues; a full party wipe resets the fight with `fight + 1` | L3 | Gate |
| MPT-18 | Successful revive | B downed | A channels 4 s next to B | The server accepts; B stands at 25% HP with invulnerability; the pool charge is used; A's cooldown is set | L1, L3 | Gate |
| MPT-19 | Interrupted revive | B downed | A starts; a foe hits A at 2 s | Cancelled; no charge used; B still downed; A can restart | L1, L3 | Gate |
| MPT-20 | Spoofing damage or rewards | Four players; X is a forging client | X sends forged `hit` with d = 80, forged `parry` on the boss ×20/s, forged `revive`, forged `hurt` to A, forged snapshot with a later `hs`, calls `vm_mob_reward` for foes it never engaged, calls `vm_boss_hit` with `p_heavy`, `p_behind`, `p_dizzy` at 4/s | Every forgery is rejected or has no lasting effect; see §4 for each | L1, L2, L3 | Gate |
| MPT-21 | Several players claim the same reward | Three participants, one foe | All three call `vm_mob_reward` at once, twice each, and once after reconnecting | Each eligible character paid exactly once for that spawn generation; the foe is consumed once; responses on retries are identical to the first | L1, L3 | Gate |
| MPT-22 | Persistence after everyone leaves | Four players mid-progress | All disconnect; wait 2 min; two return | World flags, boss pools (dead bosses stay dead; abandoned fights reset), nodes, dead-foe timers, inventories, positions and quests are as left | L3, L4 | Gate |
| MPT-23 | Chapter II online walk-through | Migrated test project | Four characters at the end of `q_keep` | Road opens with `content ≥ 2`; Wasteland, Citadel, `q_wasteland` steps, the Grave King kill and rewards all work online; existing characters' inventories unchanged | L4 | Gate |
| MPT-24 | Migration safety | Fixture from the live inventory | Apply `schema.sql` + `seed.sql` twice | Second apply is a no-op; all fixture rows intact; `vm_boss_fill` adds missing bosses | L1 (PGlite), L4 | Gate |
| MPT-25 | Codex follows the character | Character with Marks on device 1 | Play online on device 2 with the same key | Marks, Talents and bestiary match; counters never decrease | L3 | Gate (after MP-40) |
| MPT-26 | Single player unchanged | Single player world | Fight each boss and a pack | Boss health, damage and rewards bit-identical to the pre-change baseline recorded in MP-T1 | L1, L3 | Gate |

## 4. Security assertions (expanding MPT-20)

| ID | Forgery | Before Stage A/B | Required after | Layer |
| --- | --- | --- | --- | --- |
| SEC-01 | Outsider joins `vm-<world>` with the publishable key | Succeeds (public channel) | Join refused by RLS on `realtime.messages` | L4 |
| SEC-02 | `hit` with d = 80 from far away or without a swing | Applied | Ignored; runner recomputes damage from the sender's weapon; out-of-reach hits dropped | L2, L3 |
| SEC-03 | `parry` spam on a boss | Stun-lock | At most one stagger per 8 s; `vm_parry` denies outside attack windows | L1, L3 |
| SEC-04 | Forged `revive` | Revives | No effect without a server token | L3 |
| SEC-05 | `hurt` or `hz` from a non-runner | Damages | Ignored | L2 |
| SEC-06 | Snapshot with a later `hs` | Takes over the zone | Ignored unless the sender holds the server lease | L2, L3 |
| SEC-07 | `vm_mob_reward` for a foe never engaged | Before MP-12 `vm_loot` pays the first caller | Refused | L1 |
| SEC-08 | `vm_mob_killed` faster than the minimum time to kill | — | Refused, logged | L1 |
| SEC-09 | `vm_boss_hit` four heavy, behind, dizzy blows a second | Accepted at 4/s | Limited by weapon heavy recovery; behind and dizzy outside windows ignored | L1 |
| SEC-10 | `vm_heartbeat` with p_hp = max after being hurt | Heals | HP not persisted from the heartbeat | L1 |
| SEC-11 | Replayed bundle (old `q`) | Applied | Dropped, counter increments | L2 |
| SEC-12 | Duplicate reward claims across reconnect | Idempotent for bosses only | Idempotent everywhere | L1 |
| SEC-13 | Forged `flag` event | Opens gates on screen | No visible change without the server flag | L3 |
| SEC-14 | Unique reward in a second world | One copy (soulbound) | Still one copy | L1 |
| SEC-15 | A member broadcasts on the server-only topic `vm-<world>-srv` (fake revive token, fake boss death) | — | Insert refused by RLS; no client acts on it | L4 |
| SEC-16 | Heartbeat claims more health than regen plus recorded consumables allow | Accepted | Clamped to the bound | L1 |
| SEC-17 | An idle member stands in the arena for a whole boss fight | Paid | Not eligible (presence alone is not enough) | L1, L3 |
| SEC-18 | A member revives once and does nothing else | Paid (old rule) | Not eligible | L1 |

**Trust-model reminder.** Passing SEC-01…SEC-18 shows that the private-world model holds (design §2.0). It does **not** show that a dishonest runner or a member's own combat health is protected. Test reports must not claim otherwise.

## 4A. Campaign-length co-op tests

The full two-player and four-player campaign runs, mixed progression and failure recovery are specified in `END_TO_END_PLAYTHROUGH_TEST_SPECIFICATION.md` (Tests C, D, E, F). They are Gate tests for the multiplayer release in addition to MPT-01…26.

## 5. Soak test (MP-T5)

**Configuration.** Supabase test project on the plan intended for launch. Four Playwright contexts on two machines in different networks, plus two real phones (one iPhone in Safari, one Android in Chrome) for at least 20 minutes. Script loop for ≥ 60 minutes:

1. Walk between three zones.
2. Fight packs.
3. Fight Boe twice (one win, one wipe).
4. Revive and interrupt.
5. Lock a phone for 30 s.
6. Toggle the network on one context every 10 minutes.
7. Gather and craft.

**Recorded per minute.** Disconnects, reconnects (and time to recover), failed RPCs by function and error, state mismatches (foe HP or boss HP or position differing beyond tolerance between clients, sampled every 5 s), runner lease changes, messages sent and received per client and the project total from the Realtime report, payload sizes, client heap and frame time, database CPU and connection count from the Supabase report, and finally world persistence after all clients leave.

**Pass.**

- Zero data loss.
- Zero duplicate rewards.
- No state mismatch lasting over 3 s.
- No crash.
- Project message rate ≤ 80% of the plan's quota at peak.
- Every disconnect recovered without a reload, within 15 s of the network returning.
- Report filed as `Docs/perf/MP_SOAK_<date>.md` with raw JSON attached.

## 6. Balance measurement runs (MP-T6)

Bots run each boss 10 times at n = 1, 2, 3, 4 with a fixed script (approach, attack, dodge on tell, revive when someone is down) to confirm the scaling and mechanics are wired: health, damage, adds, revive pool, poise. Human sessions then produce the real numbers for the metric bands in the design §9, using `web/scripts/balance-report.mjs`. Bot numbers are never quoted as difficulty evidence.
