# Veyrmarch multiplayer and co-op difficulty design

Written 29 November 2026 from a reading of production commit `eb6ca56` (`devin/veyrmarch-overhaul`). **V5 (same day): §13** re-verifies every RPC and event against the code, makes protected and client-trusted outcomes explicit (§13.2, which wins over §12), adds the 1–4 party-size rule, the honest release plan and the Chapter II inventory checklist. **V4:** §4.3 damage authority corrected, §12 authority matrix added. **Revised after the owner's third review:**

- the trust model is now explicit (§2.0);
- sender authority uses a server-written topic (§2.3 A6);
- health persistence (§2.3 B) and boss reward eligibility (§5.2) were redesigned;
- campaign-wide co-op was added (§11). Companion to `Docs/programme/AAA_QUALITY_UPGRADE_PLAN.md` §6A, `Docs/programme/MULTIPLAYER_TEST_SPECIFICATION.md` and the MP-* tasks in `Docs/programme/TRANSFORMATION_BACKLOG.md`.

**How this was established.** By reading the code: `web/src/net/*`, `web/src/game/play/remote.ts`, the multiplayer paths of `web/src/game/Game.ts`, `web/server/schema.sql`, `seed.sql`, `dev-server.mjs`, `rpc.test.mjs`, `web/src/game/data/zones.ts` and `bosses.ts`, `web/src/ui/Online.tsx`. The 26 server tests in `rpc.test.mjs` pass on PGlite (part of the 80 in `npm test`). **No multi-client session was run for this document**, either locally or against Supabase. KNOWN_ISSUES MP-1 records a two-browser test from October, but no multi-client script is committed. Every "works" below means "the code path exists and is consistent". It does not mean "a person has played it". Section 1's last column separates the two.

**Path corrections to the brief.** There is no `web/src/net/remote.ts`. Remote players live in `web/src/game/play/remote.ts`. The other relevant files are `web/src/net/local.ts` (WebSocket transport for the dev realm), `web/src/net/solo.ts` (single player runs the same SQL in PGlite), `web/src/net/api.ts`, `web/src/net/migrate.ts` (local save import), and `web/server/db.mjs` and `gen-seed.mjs`.

## 0. The architecture in one paragraph

A world is a row in `vm_worlds`. Everything persistent (items, XP, crowns, quests, world flags, boss health, gathering nodes, dead-foe timers, positions) goes through `security definer` SQL functions (`vm_*`), which check a device key (`vm_auth`), character ownership and world membership. Live play goes over one Supabase Realtime **public** broadcast channel per world (`vm-<worldId>`), plus presence. Every client broadcasts a bundle 10, 7 or 5 times a second, holding:

- its player state (`NetPlayer`);
- queued events;
- if it is the elected **runner** of its zone, a snapshot of that zone's enemies and boss.

The runner simulates the enemies. Everyone else in that zone shows puppets. Single player uses the same SQL in PGlite with the player as the only runner.

## 1. What multiplayer supports today

Legend: ✅ code path complete and covered by a server test; 🟡 code path exists, behaviour has gaps; ❌ not supported; 🔒 deliberately shut.

| # | Area | State | Evidence | Gap | Played end to end? |
| --- | --- | --- | --- | --- | --- |
| 1 | Create and join worlds | ✅ | `vm_create_world`, `vm_join` (six-letter code, no O/0/I/1), `Online.tsx`; test "a code joins a second player" | — | Not this session |
| 2 | Four-player cap | ✅ | `vm_seats`, test "worlds hold at most four players", seats free on leave | — | No |
| 3 | Character sync (look, armour, weapon) | 🟡 | Presence carries `look`; `NetPlayer` carries `w` (weapon), `ar` (armour code), `as` (the suits drawn, since 24 Dec 2026; where it is missing, `ar` is drawn), `sh` (shield); `RemotePlayer` builds the modelled body (commit `dc65673`) | Talents, Marks and charms are not sent, so remote players never show the Mark charms | No |
| 4 | Movement and animation sync | 🟡 | `NetPlayer` has position, yaw, action `a`, normalised progress `at`, duration `du`, per-action counter `ac`, speed, sprint, block, dead. `RemotePlayer` keeps a sample buffer and draws about 1.5 ticks in the past | No sequence number or timestamp, so a late or reordered bundle is applied as if fresh; at 5 Hz a remote is drawn about 300 ms behind; no extrapolation; actions start only when the next bundle arrives | No |
| 5 | Enemy sync | 🟡 | The runner sends `MobSnap` tuples (key, x, z, yaw, state, hp, attack, timer, kind, aim) for foes near anyone; puppets apply them | Foe HP is decided by the runner alone; other clients' blows are applied only if the runner accepts their `hit` events (see §2) | No |
| 6 | Shared boss health | ✅ | One pool per boss per world in `vm_worlds.boss`; `vm_boss_hit` prices each blow on the server; heartbeat reconciles (`st.hp < b.hp`) | The boss's *attacks* and phases are still decided by the runner | No |
| 7 | Boss defeat and rewards | ✅ | On the killing blow, `vm_boss_hit` sets the world flag and pays every character with a hit in this fight, or who stood in the arena in the last 60 s, exactly once (`vm_grants` primary key). Uniques are soulbound, one per character (`vm_items_one_unique`) | Standing in the arena without fighting earns the full reward | No |
| 8 | World progression and gates | ✅ | `vm_world_flag` with `vm_world_flag_rules`; boss flags only from the boss kill; portals check flags in `vm_heartbeat` | The `flag` broadcast event is applied locally without checking (cosmetic desync, §2) | No |
| 9 | Gathering and crafting | ✅ | `vm_gather` (reach, charges, regrow), `vm_craft` (station of that kind in reach); tests B2 and others | — | No |
| 10 | Quests and progression | 🟡 | `vm_quest` checks steps on the server, per character; XP, level and crowns per character | Quests are personal. Nothing is shared or party-aware: a kill only counts for the one character who claims it (§5) | No |
| 11 | Reviving | 🟡 | Hold the gather action near a downed remote for about 0.9 s (rescuer-side 2.6 m check), then a `revive` event; the target stands up at 40% HP with 1.2 s of invulnerability | No server check, no proximity check on the receiver, no cooldown, no cost, no interruption beyond losing the action, no bleed-out timer (§6) | No |
| 12 | Death and respawn | 🟡 | `die()` shows "You fall", with a hint when a friend could help; `wake()` calls `vm_died` (deaths +1, HP to max, position cleared) and respawns at a shrine or door; the heartbeat only accepts a wake at a wake point | Unlimited wakes, and walking back into a boss fight that is still running. A party cannot wipe while one member stands (§4.7) | No |
| 13 | Disconnection | 🟡 | Presence drops the avatar; `LIVE_MS` 4 s; `vm_leave` ages the seat | A dropped phone keeps its seat until `last_seen` ages; the runner's foes freeze about 4 s (MP-3) | No |
| 14 | Reconnection | 🟡 | `supabase.ts` reopens a closed channel after 1.5 s; `Room.resume()` after sleep; same character replaces its old avatar | No resync request: a returning client waits for the next snapshot and heartbeat; events sent while away are lost | No |
| 15 | Runner election and takeover | 🟡 | Earliest live joiner in the zone; listen windows (2.5 s after connect, 1.5 s after a zone change); conflicting runners resolved by the latest takeover time `hs` | `hs` is claimed by the sender, so any client can take over a zone at will; overlap is "brief" only by honesty (§2) | No |
| 16 | Moving between zones | ✅ | `Room.setZone` drops the runner and re-elects; `vm_heartbeat` allows a zone change only through an open portal near the last saved position (test B3) | — | No |
| 17 | Players in different zones | ✅ | One runner per occupied zone; nobody simulates an empty zone | Realtime messages still go to everyone in the world, so a 4-player world pays the full fan-out cost even when nobody shares a zone | No |
| 18 | Late joiners | 🟡 | `vm_enter` returns flags, boss pools, nodes and dead foes; presence adds the avatar; the next snapshot fills foes | Joining a boss fight does not change its scaling (good). The joiner can earn full rewards by standing in the arena (§5) | No |
| 19 | Server persistence | ✅ | World flags, clock, boss pools, nodes, dead-foe timers, members, positions and inventories all in Postgres; test B14 migrates an older database in place | Live foe positions and HP are not persisted (by design) | No |
| 20 | Online Chapter II | ✅ | MP-10 (12 Dec 2026): `vm_content()` reports 2 from the Chapter II rows (override `vm_config 'content_version'`); the client opens the chapter's roads and quests when it does. Live realm checked read-only: its Chapter II rows and functions match the seed. Tests: `MP-10` in `rpc.test.mjs`, harness MPT-23 | Naming the dead stays solo-only (D14) | Two headless clients (MPT-23); not on phones |

**Solo-only systems** (`sharedNow()` returns false only in single player): hidden finds and rune stones, mining gates (ore walls), naming the dead (graves; part of Chapter II's Wasteland), bounties, Talent health bonus, boss rematches (client-only). The Codex (Marks counters, bestiary, Talents, finds, bounties, mining, naming) lives in `localStorage` under `veyrmarch.codex.<characterId>`, and in single player also in PGlite (`vm_solo_meta`). **Online, the Codex is device-local and client-trusted**, so a character's Marks and Talents do not follow them to another device.

## 2. Authority and security audit

### 2.0 Trust model: what each stage actually protects

The client-runner architecture is **not cheat-proof**, at any stage short of Stage C. This table is the contract. Nothing outside its "protected" column may be described as secure.

| Threat | Stage A + B (private invite-code worlds) | Stage C (authoritative room host) |
| --- | --- | --- |
| Outsiders reading or writing a world's channel | **Protected** (private channels, RLS membership) | Protected |
| A member forging *server outcomes*: items, XP, crowns, quest progress, world flags, boss death, unique rewards, revives, persisted health beyond plausible bounds | **Protected**: only SQL functions change them, from server-known facts and validated claims | Protected |
| A member forging another member's server-written events (revive tokens, flags, boss deaths, kills) | **Protected**: those events are written by the database on a topic members cannot write to (A6) | Protected |
| A dishonest **runner** simulating foes unfairly (foes that never hit, dying fast within plausibility bounds, attacks aimed at one friend) | **Not protected.** The lease proves *who* runs the zone, not that it runs honestly. The minimum-kill-time check bounds *how fast* rewards can be claimed; it does **not** prove that legitimate attacks happened | Protected: the host simulates |
| A member's own **combat health** (taking less damage, ignoring hits) | **Not protected.** Player health is simulated on that player's device | Protected: the host owns health |
| A member faking hits on normal foes within reach and timing bounds | **Partially**: receiver rules bound reach, swing timing and damage (recomputed from the weapon); a forger can still claim plausible hits that did not connect | Protected |
| Reward leeching by an idle member | **Partially**: eligibility needs server-recorded damage or server-recorded mechanic actions (§5.2); a member can still contribute minimally | Same, plus host-observed activity |
| Speed and teleport hacks | **Partially**: speed-checked saves; live positions bounded by receiver plausibility | Protected |

**Consequence.** Stage A + B is the right bar for friends who invited each other: it protects everything that persists and everything one friend could take from another, and it stops outsiders. It does not make a cheating friend's fights fair, and nothing short of a host can. Public matchmaking, or any way for strangers to share a world, requires Stage C (D10).

### 2.1 Who decides what

| Outcome | Decided by | Trust |
| --- | --- | --- |
| Identity, membership, seats | Server (`vm_auth`, `vm_member`) | Device key (random id + secret) in local storage; no Supabase Auth session |
| Items, crafting, gathering, shops, enchanting, caches, quests, XP from quests | Server | Strong |
| Boss health and boss rewards | Server, from client-claimed flags | Medium (§2.2 F6, F7) |
| Normal foe HP and death | **The runner client** | Weak |
| Normal foe loot and XP | Server, but triggered by any member near the spawn (`vm_loot`) | **Weak** (F4) |
| Damage to players | Runner client (`hurt` events) and each player's own client | Weak |
| Player HP persisted between sessions | Client (`vm_heartbeat p_hp`) | **None** (F8) |
| Revive | Any client (`revive` event) | **None** (F3) |
| Parry and stagger of foes and bosses | Any client (`parry` event) | **None** (F2) |
| Who simulates a zone | Self-claimed (`hs` timestamp, `c` sender id) | **None** (F9) |
| Positions | Server checks heartbeats (9.5 m/s plus 8 m slack, portals, wake points). Broadcast positions are unchecked | Medium for persistence, none for live display |

### 2.2 Findings

Every handler is in `Game.ts` `onEvent()` unless stated. The sender id `c` in a bundle is whatever the sender writes. The channel is public: anyone who knows the world's UUID and the publishable key can join it. The UUID is returned to members by `vm_enter`.

| ID | Question from the brief | Finding | Severity (private worlds) | Severity (public matchmaking) |
| --- | --- | --- | --- | --- |
| F1 | Can a player invent damage or fake a hit on a normal foe? | **Yes.** `hit` carries `d` (capped at 80) and a foe key. The runner applies it with no check of the sender's position, weapon, timing or rate, and replies `kill` to the sender. A client can delete every foe in a zone in one frame. | High | Critical |
| F2 | Can a player spoof a parry? | **Yes.** Any client can send `parry {src, t}`. The runner staggers the foe or **boss** for up to 2 s, with no check that the boss attacked or that the sender parried, and no rate limit. Repeating it stun-locks any boss. Four honest players parrying together already produce chain staggers. | High | Critical |
| F3 | Can a player revive repeatedly or remotely? | **Yes.** `revive {to}` is honoured whenever the receiver is dead. There is no distance check on the receiving side, no server involvement and no cooldown. A modified client can revive anyone anywhere, every time. | Medium | High |
| F4 | Can foes be "killed" without legitimate attacks? | **Yes, for rewards.** `vm_loot(p_mob)` pays loot and XP to whoever calls it first, if they stand within 70 m (plus walking time) of the foe's spawn. It does not check that the foe died, was fought, or that the caller hit it. Calling it for each nearby spawn key every 150 s farms loot and XP with no combat. The dead-foe timer (`dead_mobs`) makes the **first** claimant the only one paid, so honest co-op partners get nothing (§5). | High (economy) | Critical |
| F5 | Can a player hurt or kill other players? | **Yes.** `hurt` (≤ 60) and `hz` hazards (≤ 80) are accepted from any sender, not only the current runner. | Medium (griefing) | Critical |
| F6 | Is boss damage fully validated? | **Partly.** `vm_boss_hit` checks ownership, membership, arena zone and distance (using the last heartbeat, up to 20 s old), equipped weapon, level, set bonus and modifier, and throttles to one hit per 250 ms. The client still claims `p_heavy` (×1.6), `p_behind` (×1.3 with heavy) and `p_dizzy` (×1.3). Swing timing is not checked against the weapon: a script can land four "heavy, behind, dizzy" blows a second, about 3–4 times a legitimate heavy rate. | Medium | High |
| F7 | Boss reward eligibility | Anyone who was in the arena in the last 60 s by heartbeat is paid, even if they never fought or were dead the whole time. Rewards are idempotent (`vm_grants`) and uniques cannot duplicate (unique index plus a soulbound check in `vm_add_item`). Reconnecting cannot duplicate them. | Low | Medium |
| F8 | Can health be manipulated through the heartbeat? | **Yes.** `vm_heartbeat` sets `hp = clamp(p_hp, 0, max_hp)` from the client, and the client never sends below 1. Any client can restore full health at the next save. This only affects health at session start (combat HP is client-side anyway), but it is a free heal. | Low | Medium |
| F9 | Can two clients compete as runner? | **Yes.** By design, briefly, after a phone wakes. A client can also claim a later `hs` and take over a zone permanently. A takeover client can then send any foe and boss snapshots (positions, HP, deaths) to every puppet. | Medium | Critical |
| F10 | Is client position and attack timing validated? | Heartbeat positions: speed-checked (9.5 m/s × dt + 8 m) at a 5 s cadence, so a 55 m jump between saves is legal. Portals and wake points are enforced. Live broadcast positions: not checked at all. Attack timing: not checked anywhere except the 250 ms boss throttle. | Medium | High |
| F11 | Do duplicate or delayed events cause inconsistency? | **Yes.** No sequence numbers and no timestamps on bundles or events. Out-of-order player states can make a remote jitter backwards. A duplicate `bhp` with an older HP can raise a puppet boss's displayed health until the next heartbeat. `flag` and `bhp` with HP ≤ 0 can play a boss's death locally while the server still has it alive. Server state stays correct because rewards come only from `vm_boss_hit`. | Medium | Medium |
| F12 | Can a client set world flags it should not? | Server: no. `vm_world_flag` refuses boss flags and checks rules. Client display: yes. A forged `flag` event runs `applyWorldFlag` (opens gates on screen, kills the runner's boss locally). Heartbeats restore the truth for gates, but a fight can be ended on screen. | Low | Medium |
| F13 | Is the channel private? | **No.** `sb.channel(topic, { config: { broadcast, presence } })` with no `private: true` and no Supabase Auth session. Anyone with the publishable key and a world UUID can listen and send. | Medium | Critical |
| F14 | `say` events | Any member can make text appear as speech on every screen (120 characters). Rendered as text by React, so this is not script injection. Griefing only. | Low | Medium |

### 2.3 Secure design

**Principle.** Clients are allowed to decide how things *look* and how they *feel* locally (prediction, animation, effects). They are never allowed to decide alone what *persists* or what *other players lose*: items, XP, crowns, kills credited, world progress, a boss's death, another player's death or revival.

The plan has three stages. Stage A and Stage B are required for the private-world release. Stage C is required before any public matchmaking or strangers in a world.

**Stage A: make the channel and the events honest (private worlds).**

1. **Authenticated, private channels.** Give every device key a Supabase Auth identity, using anonymous sign-in or a short-lived custom JWT minted by an Edge Function after `vm_auth`. Store `auth.uid()` on `vm_players`. Open channels with `private: true` and RLS policies on `realtime.messages` that allow SELECT/INSERT on topic `vm-<world>` only for current members. Turn off "Allow public access" in Realtime settings. This closes F13. It needs owner decision D8 and must keep existing device keys working: link on first sign-in, never re-key.
2. **Bind the sender.** Presence `cid` becomes the server-issued session id returned by `vm_enter` (stored on `vm_members.session`). Receivers ignore bundles whose `c` is not a present session of a current member. Realtime broadcast does **not** authenticate payload fields, so a member can still put another member's session id in a bundle. Therefore no peer bundle may carry an outcome (A6), and peer bundles are trusted only for display and for the runner's own plausibility-checked inputs.
3. **Receiver-side rules.**
   - `hurt`, `hz`, `kill`, `breset`, `bmax` and all world snapshots are accepted only from the client the receiver currently believes is runner of that zone.
   - `revive` and `flag` are no longer accepted from peers at all; they come from server results (Stage B).
   - `parry` is accepted only from a player within 4 m of the target who has a `parry` action in their last two bundles, and only during a recorded attack window of that foe.
   - `hit` is accepted only from a sender whose last bundle places them within weapon reach + 1.5 m of the foe and whose action counter shows a swing in the last 600 ms; damage is recomputed by the runner from the sender's broadcast weapon id, never taken from `d`.
4. **Sequence numbers.** Each bundle carries `q` (a per-session counter) and `t` (sender clock in ms). Receivers drop a bundle with `q` ≤ the last applied `q` from that session (F11). Events carry their own id, `${session}:${n}`, and receivers keep a 256-entry seen-set per sender.
5. **Runner claim through the server.** New RPC `vm_claim_runner(p_zone)`: the server grants a lease on `(world, zone)` to one session for 6 s, renewed by the runner's heartbeat (which drops to a 2 s cadence while running). A snapshot is accepted only from the session holding the lease, as reported in the heartbeat answer and the `vm_claim_runner` result. This removes self-claimed `hs` and F9. Takeover still works: when a lease lapses, the next claimant gets it.
6. **Server-written topic for outcomes.** Every event that changes another client's state in a way that matters is written by the database, not by a client: revive tokens, world flags, boss death and reset, mob death confirmations, encounter locks and phase changes. The writing SQL function calls `realtime.send(...)` on a separate topic `vm-<world>-srv`. RLS on `realtime.messages` gives members SELECT on that topic and **no INSERT**. Clients act on outcomes only from that topic, so a member cannot forge them. (Verify in the MP-04 spike that the project's Realtime version supports database-sent broadcast on private channels with this policy shape. If it does not, fall back to clients reading outcomes from the heartbeat or RPC response, which is slower but equally safe.)

**Stage B: server-validated intents for every outcome.** New or changed RPCs. All of them are `security definer`, idempotent, and keyed by a client-generated intent id stored for 10 minutes.

| RPC | Replaces | Checks | Effect |
| --- | --- | --- | --- |
| `vm_mob_engage(p_mob, p_x, p_z)` | — | Member, in the foe's zone, within 25 m of the claimed point, claimed point within the heartbeat speed budget | Inserts `(world, mob, spawn_gen, character)` into `vm_engagements`. One cheap insert per foe per character per spawn; rate-limited to 4/s |
| `vm_mob_killed(p_mob, p_x, p_z)` | first half of `vm_loot` | Caller holds the zone's runner lease; foe alive in this spawn generation; **minimum time to kill**: `now − engage_first ≥ foe_hp / (Σ max DPS of engaged characters) × 0.7`, where max DPS comes from each character's equipped weapon and level on the server | Marks the foe dead with `spawn_gen`, writes the death position |
| `vm_mob_reward(p_mob)` | second half of `vm_loot` | Foe dead in the current generation within the last 30 s; caller engaged this generation, or within 30 m of the death position by heartbeat; not already paid for this generation | **Personal** XP and a personal loot roll (§5) |
| `vm_down()` / `vm_revive_start(p_target)` / `vm_revive_finish(p_target)` | `revive` event | §6 | Server-held downed state, revive timer, resource |
| `vm_parry(p_src, p_kind)` (bosses only) | `parry` event for bosses | Boss is in an attack window (the runner reports windows in its lease heartbeat, at most 1 per 0.3 s); caller in arena; per-boss stagger immunity (§4.5) | The server answers with granted or denied; the runner applies a stagger only on a granted parry |
| `vm_boss_hit` (changed) | — | Add: heavy blows limited by the weapon's heavy recovery (from `vm_item_defs`); `p_behind` and `p_dizzy` accepted only inside the windows the runner reported (dizzy) or when the server-computed bearing from the last broadcast position agrees (behind) | Same pool, same rewards |
| `vm_heartbeat` (changed) | — | **Bounded health persistence** instead of trusting `p_hp`: the server accepts `hp_new ≤ hp_last + regen × Δt + Σ heals of items consumed through `vm_use` since the last beat`, never above `max_hp`, and any decrease. `vm_down` sets 0; `vm_died`/wake sets the wake value. This stops free heals without resetting health each session. It is still **not** health authority: combat damage is client-simulated (§2.0) | Closes F8 as a persistence exploit (D13 revised) |

Two notes on Stage B:

- **Why not one RPC per hit?** The cost would be several calls a second per player through PostgREST, and the latency would make combat feel laggy. Engagement plus a server-checked minimum kill time gives most of the protection for normal foes at about one call per foe per player.
- **What Stage B does not stop** (see §2.0). The minimum-kill-time check is a **plausibility bound on reward rate**, not proof of attacks. The runner lease identifies the simulator; it does not make it honest. Player combat health is client-side. All three are accepted under the private-world trust model and are exactly what Stage C exists to close.

**Stage C: authoritative room host (before public matchmaking).** A small server process per active world runs the enemy and boss simulation at 20 Hz, using TypeScript that is shared with the client (`mobs.ts`, `boss*.ts` logic split from rendering). Clients send intents (move, attack, parry, revive) and receive snapshots. Supabase stays the database of record; the host calls the same SQL functions with a service key. Options, to be costed in task MP-30 before any choice:

| Option | Shape | Fit | Cost model | Risks |
| --- | --- | --- | --- | --- |
| Cloudflare Durable Objects | One object per world with WebSockets, TypeScript, sleeps when idle | Good: per-world state, global edge | Requests + duration (verify current pricing) | New vendor; CPU limits per request |
| Small Node service (Fly.io, Render, Railway) with `ws` or Colyseus (MIT) | One process holds many rooms | Good; closest to `dev-server.mjs`, which is already a relay | Always-on instance per region (verify current pricing) | Ops: scaling, deploys, health |
| Supabase Edge Functions | Stateless request/response | **Poor**: cannot hold a 20 Hz simulation loop | — | — |
| Keep peer runner + Stage B only | No new infrastructure | Adequate for private worlds only | Zero | Cheating among friends remains possible |

**Recommendation.** Ship the private-world release on Stage A + B. Keep Supabase Realtime and Postgres. Do not add public matchmaking until Stage C exists and passes the security tests (decision D10).

## 3. Online Chapter II

**What the repository already has.** `seed.sql` contains the Chapter II content:

- the Wasteland and Citadel zones and portals;
- the Wasteland foe spawns (`ws1`…);
- the grave-iron, stone and wood nodes;
- the `grave_king` boss row (HP 1800, scale 0.65);
- the quests `q_wasteland` and `q_last_rites`;
- the shops and shrines.

The client code for both zones and the Grave King exists. The blocker is the comment on `CHAPTER2_ONLINE`: the **live** Supabase database has not been given the current `schema.sql` and `seed.sql`. This session had no access to the live database and did not inspect it.

**Required work** (task MP-10, with sub-tasks MP-10a to MP-10h):

1. **Inventory the live database, read only (owner gives temporary read access or runs the queries).** Record: the schema version (functions, columns, indexes); the row counts of `vm_zones`, `vm_portals`, `vm_mob_spawns`, `vm_nodes`, `vm_bosses`, `vm_quests`, `vm_shops`, `vm_shrines`, `vm_world_flag_rules`, `vm_cache_spots`; and the numbers of worlds, characters and items. Commit the output as `Docs/ops/LIVE_DB_INVENTORY_<date>.md` with no personal data.
2. **Create a separate Supabase test project** (or a Supabase branch). Restore the live schema and a scrubbed data copy into it (worlds, members, characters and items with names replaced). Never point a test at production.
3. **Migration script.** `web/server/schema.sql` is written to be idempotent and B14 proves an in-place upgrade from the v1 fixture. Add a fixture taken from the inventory in step 1 (`fixtures/live-2026-12-schema.sql`) and a test that applies `schema.sql` + `seed.sql` over it and asserts:
   - every existing world, member, character and item survives unchanged;
   - `vm_boss_fill` adds `grave_king` to existing worlds with full health and `fight 1`;
   - `vm_world_flag_rules` contains `citadel_gate` with its keeper rule;
   - every `chapter: 2` portal in `zones.ts` exists in `vm_portals` with the same flag;
   - `gen-seed.mjs` output equals the committed `seed.sql` (no drift).
4. **Close the solo-only gaps that Chapter II depends on.** Naming the dead is a Wasteland mechanic. It is solo-only today (`GRAVES` hidden when shared). Server-side: `vm_take_name(p_grave)` (stand at the grave, one name carried at a time, recorded on the member) and `vm_name_dead(p_mob)` (runner-lease check, foe within reach, consumes the name, marks the foe laid to rest for this spawn generation, pays its reward). If the owner prefers, ship Chapter II online without naming the dead first, and say so in the release notes (decision D14).
5. **Replace the compile-time flag with a server capability.** `vm_enter` and `vm_heartbeat` return `content: 2` from `vm_config('content_version')`. The client opens chapter roads when `content ≥ 2`. Deployment order then cannot break anything: migrate the database first (old clients keep working, proven by B14), deploy the client second, and set `content_version` to 2 last.
6. **Quests.** Remove the `q_keep` and `q_wasteland` online special case in `questCall()` behind the same capability. Test that `q_keep` completes online and offers `q_wasteland`, and that its steps (reach, talk, kill counts from `vm_mob_reward`, the `citadel_gate` flag, boss) are all server-checked.
7. **Rehearse on the test project** with four players through the multiplayer harness (MP-T suite, scenarios 10, 11, 12, 22, plus a Chapter II walk-through). Record the results.
8. **Production rollout (owner-approved).**
   1. Take a database backup.
   2. Apply the migration in a quiet window.
   3. Run the read-only inventory again and diff it.
   4. Set `content_version`.
   5. Verify with two real phones.
   6. Rollback path: setting `content_version` back to 1 closes the roads again. Data is never removed.

## 4. Automatic co-op challenge system

### 4.1 What the existing scaling actually does

`vm_boss_reset` sets `max = hp × (1 + scale × (n − 1))`. Here `n` is the number of members whose **last heartbeat** placed them inside the boss's reach in the last 20 s, clamped to 1–4. It runs when the runner sees someone enter the arena (the boss intro) and when an abandoned fight resets. Seeded scales: Cookie 0.6, Boe 0.6, Finlay 0.65, Grave King 0.65. Damage to players is not scaled.

The key number is the time to kill compared with solo, assuming equal damage per player:

| Players | Health now (scale 0.6) | Time to kill vs solo now | Health in the brief | Time to kill vs solo (brief) |
| --- | --- | --- | --- | --- |
| 1 | 1.0× | 1.00 | 1.0× | 1.00 |
| 2 | 1.6× | **0.80** | 2.0× | 1.00 |
| 3 | 2.2× | **0.73** | 3.1× | 1.03 |
| 4 | 2.8× | **0.70** | 4.3× | 1.08 |

Problems with today's system:

- **Health scaling makes co-op faster.** A four-player fight ends 30% sooner than solo.
- **Incoming damage per player falls with party size.** Bosses and foes pick one target (`target: PlayerState`, "the nearest one, re-picked now and then"), so each player takes about 1/n of the attacks. This makes co-op easier than the health table alone suggests, and is the larger effect.
- **Staggers stack.** Every player's heavy blows and parries stagger the same boss, so four players chain-stagger it.
- **Unlimited lives.** A downed player can wake at a shrine and walk back in. The fight resets only if the arena is empty for 6 s, so a party never wipes while one member stands.
- **The party count can be wrong.** It uses heartbeats (5 s cadence, 20 s freshness), so a player who walked in 3 s ago may be missed, and a player who died in the arena is counted until their position clears.
- **Normal encounters are not scaled at all.**
- **The formula cannot express the brief's curve.** The brief's targets (2.0, 3.1, 4.3) are not linear, so a single `scale` cannot produce them.

### 4.2 The system (extends the existing one; no duplicate)

One concept, an **encounter**, used by bosses now and by elite packs and world events later.

| Rule | Implementation |
| --- | --- |
| Participants | Members who called `vm_encounter_join(p_encounter)` while inside its area within the last 10 s, who are connected (seen in the last 10 s) and not downed past bleed-out. The runner calls join for its own client and each client calls it for itself when it crosses into the arena, so the count no longer waits for a heartbeat |
| Lock | At the boss intro (or at a pack's first aggro), the server records `n_locked` in the boss JSON (`party`) and returns the scaled `max` |
| Grace window | For the first 20 s, a new participant raises `n_locked` by one; health scales proportionally (`hp_new = hp × max_new / max_old`), so the remaining fraction is preserved. After 20 s the party size is frozen for the fight |
| Leaving | A player who leaves or disconnects does **not** lower `n_locked` during the fight (no farming by stepping out). If the participant count falls below `n_locked − 1` for 30 s, the fight may down-scale once, by one step, to avoid an unwinnable fight after a disconnection, health again proportional |
| Independence | Each encounter keeps its own `n_locked`; two bosses in two zones scale separately |
| Solo | `n_locked = 1` → every multiplier is exactly 1.0. Single player runs the same SQL with one member, so its difficulty is bit-identical to today |
| Persistent worlds | The lock lives in the world's boss JSON, so a reload or a runner change mid-fight keeps it |
| Gear neutrality | Scaling uses party size only, never item levels or character levels. A weak character is not punished by a strong friend; a strong friend simply makes the group better |

**Data.** Replace the meaning of `vm_bosses.scale` with an optional `party jsonb` column per boss. When it is absent, a project-wide default in `vm_config('party')` applies:

```json
{ "hp":  [1.0, 2.0, 3.1, 4.3],
  "dmg": [1.0, 1.10, 1.20, 1.30],
  "poise": [1.0, 1.6, 2.2, 2.8],
  "adds": [0, 1, 2, 3],
  "revives": [0, 2, 2, 3] }
```

**Two candidate configurations (V4 reconciliation).** Both ship as data; neither is final.

- **Config A**, the owner's proposal (above, `hp` 1.0/2.0/3.1/4.3).
- **Config B**, mechanics-led (`hp` 1.0/1.8/2.6/3.4, same `dmg`).

MP-51 plays both with human parties and picks per boss by the metric bands in §9. The default until then is **Config A**, because it is the owner's stated starting point.

`scale` stays readable for old rows and tests. `vm_boss_reset` reads `party.hp[n-1]`. These numbers are the brief's **starting proposal** and will be tuned by measurement (§8). They are data, so a balance change is a seed change, not a code change.

### 4.3 Damage and targeting

- **Damage (V4 correction).** V3 said the runner scales boss damage and "the server does not need to check this". That sentence is withdrawn: it described a client-decided outcome as if it did not matter. What actually happens, and what is claimed:

  | Outcome | Who decides under Stage A + B | Status |
  | --- | --- | --- |
  | The party size `n_locked` and therefore which multiplier applies | **Server** (`vm_encounter_join`, lock in the boss JSON); broadcast on the server topic | Server-authoritative |
  | The multiplier table itself | **Server** (`vm_config('party')`), sent with the lock | Server-authoritative |
  | Whether a boss attack hits a given player, and the damage applied to their health | **Runner client** computes the hit; **the hit player's own client** applies `hurt` to its own health | **Client-decided.** Not server-authoritative. Accepted only under the private-world trust model (§2.0) |
  | Persisted health between sessions | Server, bounded (§2.3 B) | Server-bounded, not authoritative |
  | Downs, revives, deaths that affect rewards | Server RPCs (`vm_down`, `vm_revive_*`, `vm_died`) | Server-authoritative for their consequences; the *cause* (reaching 0 HP) is client-reported |

  So the damage multiplier is applied by the runner, and its *parameters* are server-owned. Its *application* is client-side, like all combat health. Stage C (host-simulated foes and health) is the only route to authoritative damage. No document may call boss damage server-authoritative before Stage C.
- **Targeting** (the bigger lever). Bosses keep a threat table. Threat comes from damage dealt (×1), healing or reviving (×1.5), taunting actions such as a shield bash (×3), and proximity. The boss switches to the top threat holder every 6–10 s, and may switch immediately after a parry or a back-stab, which punishes standing behind it forever. At n ≥ 2, at least one attack per phase is **multi-target** (hits two or more players at once) and at least one is **arena-wide** (everyone must dodge, block or reach cover). This is what stops "four people stand beside the boss and swing".

### 4.4 Boss patterns by party size

Every boss gets one extra mechanic that only appears at n ≥ 2, and a stronger version at n ≥ 3. The mechanics are written for the existing bosses and their established fiction:

| Boss | n ≥ 2 | n ≥ 3–4 | Coordination it asks for |
| --- | --- | --- | --- |
| **Cookie** (nursery, music box) | *Wind-up keys*: two keys appear on opposite walls; while both stand unwound, Cookie's perch is shielded. Two players must hold them for 3 s within 2 s of each other | *Toy chorus*: wind-up soldiers march from the toy-box doors in a line; one player must hold the doorway with block while the others damage Cookie | Split up, communicate timing, protect a holder |
| **Boe** (collared hound, bell) | *Bell tether*: Boe chains the player with the most threat to his collar bell; the others must strike the chain post to free them before the howl | *Kennel pack*: two hounds join at 60% and 30% health; if a downed player is not reached within 10 s, the hounds go for the rescuer | Peel for a teammate, assign one to adds |
| **Finlay** (circle, "leave the circle when he speaks") | *Sworn circle*: the circle appears under **two** players at once; each must leave in a different direction or the circles merge and double the damage | *Oath duel*: Finlay marks one player for a duel; the others cannot damage him for 8 s and must defend the duellist from his guard | Spacing, swapping roles, patience |
| **Grave King** (his court rises) | *Court of bones*: when a court skeleton falls it rises again unless someone stands on its grave for 2 s | *Crown of femurs*: the King draws power from two lit braziers; both must be doused within 4 s of each other to open his stagger window | Split pairs, simultaneous objectives |

Each mechanic has a solo-safe fallback: at n = 1 it simply does not appear. Every mechanic must have a body tell and a sound cue (art bible "readable combat").

### 4.5 Stagger and poise

- Every boss has **poise**: `base × poise[n-1]`. Blows reduce it. It regenerates after 3 s without a hit.
- Breaking poise staggers the boss and opens the "Reeling" bonus. After a stagger the boss is **immune to stagger for 8 s** and recovers poise to full.
- Parries count as large poise damage, not as an automatic stagger, at n ≥ 2. A perfect parry still staggers ordinary foes.
- At most one stagger per 8 s window per boss, whatever the party size. This is enforced on the runner and, with Stage B, by `vm_parry`.

### 4.6 Adds and composition

- `adds[n-1]` extra minions join at each phase change. The types are chosen per boss (the court, the hounds, the toy soldiers).
- **Normal packs.** When a pack aggroes, the runner counts the players within 30 m and asks the server for `vm_encounter_join` on the pack's encounter id. The response sets the pack's `n_locked`. Each extra player adds one foe from the zone's "support" list (a shield, a thrower or a shaman, the EN-01 roles). Each foe's health is multiplied by `1 + 0.35 × (n − 1)` (provisional), and its damage by `dmg[n-1]`.
- **Roaming elites.** Health × `hp[n-1]`, as for bosses, with their own threat table.

### 4.7 Death, downs and wipes in encounters

The revive rules are in §6. In a boss encounter:

- A player who **bleeds out** cannot wake back into the arena while the fight continues. They respawn at the shrine and the arena gate is shut to them until the fight ends.
- The **party wipes** when every participant is downed or dead. The fight then resets (health to full at the locked size, `fight + 1`).
- Revives draw from the **encounter's revive pool**, `revives[n-1]` (two at n = 2–3, three at n = 4). The pool is shared and visible on the boss bar.

### 4.8 What players get for the extra difficulty

The rewards are in §5. Every co-op boss kill, and every elite pack at n ≥ 2, adds a **co-op token** ("Shared Oath") to each participant, capped at one per boss per day per character. Tokens buy cosmetic set variants and trophy plaques from a Hearthfen vendor. They never buy power the solo player cannot earn. This makes the harder fight worth it without inflating crowns.

## 5. Rewards that are fair and do not flood the economy

### 5.1 Today

| Source | Who is paid | Problem |
| --- | --- | --- |
| Normal foe (`vm_loot`) | The first caller near the spawn. The runner sends `kill` to whoever landed the last blow | Partners get no XP and no loot. Also F4 |
| Boss (`vm_boss_hit`) | Everyone with a hit this fight, plus anyone in the arena within 60 s | Standing in the arena earns the full reward (F7) |
| Quests | Per character, server-checked | Kill steps count only the claimant's kills, so a partner's quest stalls |

### 5.2 Model

- **Shared foe, personal rewards.** A foe dies once (`vm_mob_killed`, one spawn generation). Each eligible participant then claims `vm_mob_reward` once and receives:
  - **XP:** the full kind XP ÷ `xp_split[n-1]`, with `xp_split = [1.0, 1.6, 2.1, 2.6]`. A participant earns 62%, 48% or 38% of a solo kill's XP, while the party kills faster. That keeps XP per hour per player roughly flat in co-op, so the economy does not multiply.
  - **A personal loot roll** at the kind's drop table. Materials have a per-character chance multiplier of `1/n` plus a minimum of 0.4 × the solo chance. Uniques never drop from normal foes.
  - **Kill credit** for quest steps and the bestiary, full for every participant.
- **Eligibility.** The participant engaged this foe this spawn generation (`vm_engagements`). Or they are within 30 m of the death position and were engaged with the same pack within 20 s (an assist without a last hit). Downed participants still qualify if they engaged. Players merely nearby do not.
- **Bosses.** Keep `vm_grants` and the soulbound unique index exactly as they are. Remove the "stood in the arena in the last 60 s" rule. Eligibility needs **both** of these:

  1. **Presence.** Joined the encounter (`vm_encounter_join`) and was alive and in the arena, by heartbeats at the 2 s fight cadence, for at least 50% of the fight's duration.
  2. **Contribution**, any one of:
     - **(a)** server-priced damage (`vm_boss_hits`) ≥ `max(3%, 35% of a fair share = 0.35/n)` of the boss's health;
     - **(b)** two or more server-validated mechanic actions (`vm_encounter_action`: winding a key, freeing a tethered player, standing on a grave, dousing a brazier), **or** two or more validated revives;
     - **(c)** being the target of at least 20% of the boss's attacks while blocking or dodging, as reported by the runner. This option counts only together with (a) or (b) at 1.5% damage, because runner reports are trusted only under the private-world model.

  A single revive or simple presence is never enough. Under the private-world trust model a member can still contribute minimally; that is accepted and recorded in §2.0. Crowns and XP per eligible participant stay at the boss's listed value. The co-op token is added (§4.8).
- **Idempotence.** Every reward RPC takes the intent id plus `(world, mob, spawn_gen, character)` or `(world, boss, character)` as a unique key. A reconnect, retry or replayed message returns the stored result.
- **Never two copies of a unique.** The existing unique index plus the `vm_add_item` soulbound check stay. Add a test that two worlds killing the same boss do not give one character two copies.

## 6. Revive

### 6.1 Rules

| Rule | Exploration (open world) | Boss encounter |
| --- | --- | --- |
| Downed state | At 0 HP a player is **downed**, not dead: they crawl slowly, cannot attack or use items, a red ring and an icon show on everyone's screen. `vm_down()` records `downed_at` | Same |
| Bleed-out | 30 s, then dead: respawn at a shrine. A downed player may give up early | 20 s. After that the player is dead for this fight (§4.7) |
| Who can revive | Any living party member within 2.0 m, by server position | Same, and only while the encounter's revive pool has a charge |
| Timer | 3.0 s channel; the rescuer cannot attack or block; they can cancel | 4.0 s |
| Interruption | Any hit on the rescuer, or moving more than 1 m, cancels. The rescuer takes 25% more damage while channelling | Same |
| Cost | Rescuer cooldown 60 s per target | One charge from the shared pool. Rescuer cooldown 45 s |
| On success | Target at 30% HP, 2 s invulnerability, then 10 s of "Shaken" (−20% stamina regeneration) | Target at 25% HP, 1.5 s invulnerability, "Shaken" 15 s |
| Repeated downs | A second down within 60 s halves the bleed-out time | Same |
| Solo | No downed state: death works exactly as today | — |

### 6.2 Server validation

| RPC | Checks |
| --- | --- |
| `vm_down()` | Caller is a member; records `downed_at` and the position (claimed, checked against the heartbeat speed budget) |
| `vm_revive_start(p_target)` | The rescuer is not downed; the target was downed less than bleed-out ago and not revived since; the claimed positions of both are within 2.0 m + latency slack (1.0 m) and within the speed budget of their last saves; the rescuer is not on cooldown for that target; the encounter pool has a charge (when in one) |
| `vm_revive_finish(p_target)` | At least 3.0 s (or 4.0) since start; the rescuer's start record is still open (an interruption sends `vm_revive_cancel`; the runner also cancels when its simulation hits the rescuer); then marks the target revived, consumes the charge, sets the cooldown, and returns a revive token |

The target client stands up only on a `revive` event that carries the server's token. The target checks it against its own `vm_down` record through the next heartbeat, so a forged event without a server token does nothing (closes F3).

## 7. Synchronisation

### 7.1 What already works (keep)

- The action id + normalised progress + per-action counter in `NetPlayer`: a remote replays a whole swing even if only one bundle shows it.
- The interpolation buffer drawn about 1.5 ticks back.
- Weapon, armour code, shield and look.
- The dead flag.
- The boss and foe snapshots with their attack state, target aim and timer, so telegraphs are visible on puppets.
- Zone-scoped snapshots.

### 7.2 Is 10 / 7 / 5 Hz enough?

**Message budget per world (the repository's own model).** About N² × r messages per second (N senders × r, delivered to N − 1 receivers each, plus the sends). That gives 2 players at 10 Hz ≈ 40, 3 at 7 ≈ 63, and 4 at 5 ≈ 80. These are estimates; the real counts must come from the Realtime report (MP-T soak). Supabase lists the Free plan at **100 messages per second per project**, not per world, and Pro at 500. So on the Free plan, **one** busy four-player world already uses most of the whole project's budget, and two cannot run at once. This is the binding constraint, more than smoothness.

**Smoothness.** At 5 Hz an update arrives every 200 ms, and the buffer draws a remote about 300 ms in the past. Movement interpolates acceptably. The problems are:

- action starts are up to 200 ms late, so a remote's swing visibly lags its hit sparks;
- a sharp turn or dodge is cut off between samples;
- boss snapshots at 5 Hz make large bosses step visibly.

**Changes** (MP-20 to MP-24):

1. **Event-driven action starts.** On a new action (`ac` change), send an urgent mini-event `{k:"act", a, ac, t, x, z, yw}` at once (the queue already supports urgent flushes). Steady state then runs at 6 Hz.
2. **Send on change only.** Skip a bundle entirely when position, yaw and action are unchanged (idle players, menus). This roughly halves traffic in towns.
3. **Zone-filtered fan-out.** Supabase broadcast goes to everyone in the topic. Use one topic per world **and zone** (`vm-<world>-<zone>`) for player and snapshot traffic, and keep a world topic for presence and rare events. Players in different zones then cost nothing to each other.
4. **Sequence and time.** Add `q` and `t` (§2.3 A4). Interpolate on sender time, not arrival time. Extrapolate up to 150 ms with velocity and clamp.
5. **Recovery.** After a reconnection or a gap over 2 s, the client sends `{k:"sync?"}`. The zone runner answers within 300 ms with a full snapshot, and the client fetches `vm_world_json` for flags and boss pools.
6. **Rates after these changes.** 15 Hz for 2 players, 10 Hz for 3–4 inside the same zone, 4 Hz to other zones, with a measured cap of 25 messages/s per world on Free. If the owner wants several simultaneous four-player worlds, the Pro plan (500/s) or a relay host (Stage C) is required (decision D9).

## 8. Progression and saves

### 8.1 Where each thing lives today

| Data | Owner today | Storage | Cross-device? |
| --- | --- | --- | --- |
| Device key | Player | `localStorage` (`ident.ts`); can be copied in Settings | Manually |
| Characters, look, level, XP, crowns, items, equipment, quests, kill counts, deaths, play time, flags (talked, voss, ember, boss flags) | Character | Server (`vm_characters`, `vm_items`) online; PGlite in single player | Yes (online) |
| Shrines found, caches opened, position, zone | Character in a world | `vm_members` | Yes |
| World flags, clock, bosses, nodes, dead foes | World | `vm_worlds` | Shared |
| **Codex: Marks counters, bestiary ranks, Talents spent, finds, bounties, mining walls, names, deeds** | Character, but **stored per device** | `localStorage` `veyrmarch.codex.<charId>`; PGlite meta in single player | **No** |
| Settings, quality, volume, touch layout | Device | `localStorage` | No (correct) |
| Single-player worlds | Device | PGlite in IndexedDB; save to file and load from file | Manually |

### 8.2 Target

| Data | Should belong to | Shared or personal | Change |
| --- | --- | --- | --- |
| Marks and their counters | Character (server) | Personal | MP-40: `vm_characters.codex jsonb` with a server-side counter update; kills, parries, rolls and deaths come from server events where the server knows them (kills from `vm_mob_reward`, deaths from `vm_down`/`vm_died`, crafts from `vm_craft`); counters the server cannot observe (rolls through attacks, parries) are client-reported, rate-limited, and capped per minute |
| Disciplines / Talents | Character (server) | Personal | After D1: points from server level; node unlocks gated on server-held Marks; spending through `vm_talent(p_node)` |
| Bestiary ranks | Character | Personal | From server kill counts (already in `kill_counts`) |
| Quests | Character | Personal, with **party credit**: kill and boss steps credit every eligible participant (§5) | Uses `vm_mob_reward` |
| Hidden finds and rune stones | Character per world | Personal (each player finds their own) | `vm_member_flag` already handles caches; extend to finds (MP-41) |
| Mining walls | **World** | Shared: a broken wall stays broken for everyone; the hoard pays each participant once | MP-42 |
| Naming the dead | Character carries the name; the laid-to-rest foe is world state for that spawn | — | §3 step 4 |
| Bounties | Character | Personal; party kills count for each participant | MP-43 |
| Rematches | World | Shared fight; per-character trophy | MP-44: move to server boss JSON with `rematch: true` |

**Migration.** On first online load after MP-40, the client uploads its local codex once per character (`vm_codex_import`, capped like `vm_import_character`: counters bounded by server kill counts and play time). The server keeps the larger of the stored and imported value per counter, within those bounds. Single-player codexes import into single-player worlds unchanged. Nothing is ever deleted from local storage by this migration.

## 9. Balancing metrics

**Encounter log (server).** A new table, `vm_encounters`: `world`, `boss` or encounter id, `fight`, `n_locked`, start, end, outcome (kill, wipe, abandon), duration per phase (the runner reports phase changes through `vm_encounter_phase`), damage per participant (from `vm_boss_hits`), downs, revives, deaths and bleed-outs per participant (from the revive RPCs), and adds spawned. Normal packs log the same fields at a lower rate. All rows are anonymous by character id; no personal data.

**Metrics** (computed by `web/scripts/balance-report.mjs` from a test or live export):

| Metric | Definition | Target band (to be validated by playtest) |
| --- | --- | --- |
| Time to kill ratio | median boss duration at n ÷ median solo | 1.0–1.3 |
| Damage taken per player | per-participant damage taken per minute ÷ solo | 1.1–1.4 |
| Downs per player per fight | — | ≥ solo deaths per fight; first attempts 0.5–1.5 |
| Revives per fight | — | ≥ 1 at n ≥ 3 on first attempts |
| Wipe rate | wipes ÷ attempts, first-time parties | 20–50% on first attempts, < 15% after three kills |
| Phase duration | per phase ÷ solo | 0.8–1.4; no phase over 2.5 minutes |
| Kills per minute (normal packs) | — | 1.3–2.2 × solo for n = 4 (faster, not 4×) |
| Recovery time | seconds from a down to the player standing (revive or respawn plus walk) | median < 25 s |
| Contributors | participants who dealt ≥ 10% of damage | ≥ n − 1 |

**Process.** Bots in the multiplayer harness establish mechanical baselines: whether the scaling numbers are applied, whether a scripted party can win. Real human sessions, with Charlie and friends on phones, set the bands. Change the numbers in `vm_config('party')`, never in code. Re-test the solo band after every change; solo must stay inside ±5% of today's solo time to kill and deaths.

## 10. Co-op content that is better with friends

Only features that change how people play together:

| Feature | Why it is better with friends | Depends on | Backlog |
| --- | --- | --- | --- |
| Boss co-op mechanics (§4.4) | Splitting roles, timing together | Encounter system, threat | MP-31..MP-34 |
| Roles from weapons and Marks: shield users hold attention (threat ×3 on block), Still Hand parries, Ghoststep rescues (−20% revive time), Maker's Hands heals more | Each friend brings something different, without classes | Disciplines (D1), threat | MP-35 |
| Two-key doors in each dungeon (two levers 20 m apart within 3 s) | Need to split up and talk | World flag rules with a co-op rule type | MP-36 |
| The Long Night (wave defence of Hearthfen) scaled by party | Protect villagers, cover each other | E-06 world events | MP-37 |
| One co-op-only optional boss: *the Twin Wardens* in the Kennels' sealed yard; two bosses linked by a chain that must die within 10 s of each other | Coordination, split pairs | Encounter system | MP-38 (deferred) |
| Shared mining walls and boss rematches | Progress together | §8 | MP-42, MP-44 |
| Party frame with Marks and the revive pool | See what friends bring | U-06 | MP-39 |

Rejected for now: public matchmaking (needs Stage C); PvP (no design support in the bible); raid sizes above four (the realm cap and Realtime budget).

## 11. Multiplayer across the whole campaign

The full campaign must be completable together. Requirements beyond the systems above, each tracked in the backlog:

| Campaign need | Rule | Task |
| --- | --- | --- |
| Personal openings | Each new character plays its own cold open locally before joining the shared Hearthfen | CO-01 |
| Quest progress together | Party kills, boss kills, flags and "reach" steps credit every eligible participant; `talk` and `give` steps are personal; quest offers use each character's own book | MP-15, CO-02 |
| Different quest stages in one world | A player whose quest asks for a boss already dead in this world completes the step on reaching the arena (the step is met by the world flag); no soft locks | CO-03 |
| Side stories with choices (the Missing Patrol) | Choices are personal; world consequences use the world's first choice, shown to later players as "already decided" | CO-04 |
| Naming and exploration | Names carried are personal; laid-to-rest dead are world state for that spawn; places found are personal; mining walls are world | MP-10d, MP-41, MP-42 |
| Cutscenes and boss intros | Played for everyone in the arena; any player may skip only their own view | CO-05 |
| Ending | Every participant in the Grave King kill gets the epilogue quest; a player who was absent gets it on their next visit, from the world flag | CO-06 |
| Communication without voice | Pings (look + tap: "here", "danger", "help"), the party frame, the boss bar's mechanic text, and distinct audio cues for co-op mechanics | CO-07 |
| Late joiners in a finished world | See E2E Test E3 | CO-03 |

## 12. Authority matrix (V4): what can be built where (refined by §13.2 in V5, which wins where they differ)

| Capability | Existing private-world architecture (now) | Needs stronger server authority (Stage A + B tasks) | Needs Stage C (host) | Testable without production? |
| --- | --- | --- | --- | --- |
| Join, seats, codes | Yes | — | — | Yes (L1, L3) |
| Items, crafting, shops, quests, XP | Yes (server) | Party credit (MP-15) | — | Yes |
| Boss health pool | Yes (server-priced hits) | Swing-rate and flag checks (MP-07) | Honest hit validation | Yes |
| Boss death and rewards | Yes (idempotent grants) | Eligibility rules (MP-13) | — | Yes |
| Normal foe rewards | No (F4) | Engagements + kill confirmation + personal rewards (MP-11..12) | Proof that attacks happened | Yes |
| Co-op party size and multipliers | Partly (count at intro) | Encounter lock (MP-30) | — | Yes |
| Boss damage to players | Client (runner + target) | — (parameters already server-owned after MP-30) | Yes | Yes for rules; fairness needs Stage C |
| Player health | Client | Bounded persistence (MP-06) | Authoritative | Yes |
| Revive | Client event (F3) | Server-validated revive (MP-14) | — | Yes |
| Parry/stagger on bosses | Client event (F2) | `vm_parry` + immunity (MP-32) | Honest timing | Yes |
| Runner identity | Self-claimed (F9) | Lease (MP-03) | Host replaces runners | Yes |
| Channel membership | Public (F13) | Private channels (MP-04) | — | Yes, on the Supabase **test** project only |
| Public matchmaking | Not allowed | Not allowed | Allowed only after Stage C passes SEC-01..18 against the host | — |

**Production access.** None of the above needs the production database for development or tests. Production is touched only by the owner-approved rollouts: MP-10f (Chapter II content) and the migrations that ship each MP stage, each rehearsed on the test project first.

## 13. V5 re-verification, honest limits and release plan

Re-verified on 29 November 2026 against `eb6ca56` (production `dpl_3ByAL6yFN85Dz34oVKUksU7Qd4pN`, unchanged since V4).

### 13.1 What the client actually calls (code evidence)

**RPCs called from the client** (`grep rpc("vm_…")` in `web/src`):

| Area | RPCs |
| --- | --- |
| Session and travel | `vm_register`, `vm_profile`, `vm_heartbeat` (×2), `vm_travel`, `vm_rest` |
| Combat and rewards | `vm_boss_hit`, `vm_boss_reset`, `vm_died`, `vm_loot`, `vm_use` |
| Items and crafting | `vm_buy`, `vm_sell`, `vm_craft`, `vm_enchant`, `vm_equip` (×3), `vm_gather`, `vm_trade` |
| Quests and flags | `vm_quest`, `vm_char_flag`, `vm_member_flag` |

**Broadcast events on `vm-<worldId>`:**

| Group | Events |
| --- | --- |
| Combat | `hit`, `hurt`, `kill`, `parry` |
| Boss state | `bhp`, `bmax`, `breset` |
| World | `bell`, `flag`, `node`, `wx` |
| Players | `revive`, `say`, `hx`, `hz` |

**Server checks confirmed in code:**

- **`vm_heartbeat`.**
  - Rejects movement faster than 9.5 m/s × Δt + 8 m.
  - **Accepts the client's HP**, clamped to `max_hp`. This is the gap MP-06 closes with bounded persistence.
- **`vm_loot`** (the normal-foe kill claim).
  - Checks that the spawn exists in the caller's zone.
  - Checks that the caller is within 70 m (+ speed slack).
  - Checks the respawn: a spawn can be claimed once per 150 s **per world**.
  - **It does not check that the caller damaged the foe.**
- **`vm_boss_hit`.**
  - Checks the caller is within the boss's reach.
  - Checks the caller's member row is fresh (< 20 s).
  - Throttles Ember to the cast rate.
  - **Prices the damage itself** from the equipped weapon and level.
- **`vm_boss_reset`** scales boss HP by the number of members within reach and fresh at the time of the reset.
- **`vm_quest`.**
  - Validates prerequisites, the hard level gate (CP-08 changes it for main quests) and each step.
- **`vm_died`.**
  - Records the death and restores HP server-side.
- **Revive** is a broadcast `revive` event only; **no RPC validates it**.

**Co-op progression finding (new in V5).**

- **Only the player who claims the kill gets XP for a normal foe.** The runner sends `kill` to the last hitter, who calls `vm_loot`. A teammate's claim of the same spawn returns `dup` with 0 XP.
- In a four-player party, each player therefore gets about a quarter of the solo foe XP.
- Main-quest XP and boss XP still go to each member, through `vm_quest` and the boss kill path.
- Against the quest map §5.1, a four-player party that kills half the foes falls about one level behind profile A by Act III. With CP-08 that no longer locks anything, but it shows in the level gap. **MP-12 must split normal-foe XP across eligible members** under the contribution rules in §5.2 and §2.3 B.

### 13.2 Protected server outcomes versus client-trusted behaviour (explicit)

**Rule for every document, test and release note.**

- An outcome is **protected** only if a server function validates it with data the client cannot choose.
- Everything else is **client-trusted**.
- Neither Stage A nor Stage B is cheat-proof. Only Stage C (an authoritative host) moves combat simulation off the clients.

| Outcome | Today | After Stage A | After Stage B | After Stage C |
| --- | --- | --- | --- | --- |
| Crowns and item ownership, buying, selling, crafting | **Protected** (server inventory) | Protected | Protected | Protected |
| Quest step completion | **Partly protected.** Prerequisites and step order are checked; *whether the step really happened* is client-asserted | Same | Kill steps bound to validated kills (MP-11) | Protected |
| Boss HP and boss damage *taken by the boss* | **Protected pricing.** The server sets the damage, but *whether the swing connected* is client-asserted | + rate limit per character | + swing-rate and reach-history checks | Protected |
| Boss damage *received by players* | **Client-trusted** (the player's device applies it) | Same | Bounded HP persistence (MP-06): heals capped; damage still self-applied | Protected |
| Normal-foe HP and death | **Client-trusted** (the zone runner simulates) | Runner lease and sequence numbers stop replay and spoofed runners; a dishonest *runner* can still decide | + plausibility (minimum time-to-kill per kind, MP-07) | Protected |
| Normal-foe XP and loot | **Partly protected.** Position and respawn checked; **damage not checked**; last-hitter only | Same | Contribution-based eligibility (MP-11, MP-12); minimal-contribution leeching limited, **not eliminated** | Protected |
| Player health | **Client-trusted**, clamped to max | Same | Bounded persistence: no free heals across saves; in-fight HP still client-simulated | Protected |
| Movement | **Bounded** (9.5 m/s + 8 m) | Same | Same | Protected |
| Revive | **Client-trusted** broadcast | Same | `vm_revive_*` validates distance, downed state and the revive pool (MP-12) | Protected |
| Parry and stagger effects | **Client-trusted** broadcast | Sequence-numbered | `vm_parry` window check for boss parries (MP-32) | Protected |

**Known dishonest-client capabilities that remain after Stage B, stated plainly:**

1. A client that holds the zone-runner role can decide normal-foe deaths and timings within the plausibility bounds.
2. A client can ignore damage applied to itself.
3. A client can assert boss hits it did not visually land, at a plausible rate and within reach.
4. A player can stand near a fight and contribute minimally while still meeting a low contribution threshold.

**Therefore: private worlds with friends only until Stage C passes SEC-01..18.**

### 13.3 Testing rule: party sizes 1, 2, 3 and 4

Every multiplayer-affecting task runs its scenario at **n = 1 (solo, PGlite), 2, 3 and 4** on the local realm (MP-T0 harness). **Solo is the control.**

| Comparison | Pass condition |
| --- | --- |
| Solo before vs after | Matching numbers within the CT-09 tolerance (±10% kill times; identical XP) |
| n = 2, 3, 4 | Measured against MP-51's bands (§9) |

A task that only tests n = 2 is not done. Matrix tests: `MULTIPLAYER_TEST_SPECIFICATION.md` §2 and E2E spec §4.

### 13.4 Co-op encounters that reward cooperation (V5 additions, mapped to tasks)

| Boss / content | Cooperation mechanic (works solo as well) | Task |
| --- | --- | --- |
| Cookie | Toy soldiers target the player furthest from Cookie, so one player can peel while another fights | MP-30, BS-02 |
| Boe | The collar weak point (×1.5) is exposed on the side away from his facing. A flanking partner gets it; solo players get it after a pulse | BS-03, MP-31 |
| Finlay | His guard faces one target, so a partner behind him gets an opening (×1.25, existing rule). He switches guard every 6 s at n ≥ 2 | BS-04, MP-31 |
| Grave King | Two braziers can be broken in parallel. Courtiers prefer the player who stood on a niche. Mass-call courtiers split between players | BS-01, MP-33 |
| Revive | A revive is a 3.0 s channel (4.0 s in boss fights, §6.1), and any hit on the rescuer cancels it. A third player covering the rescuer makes a revive possible under pressure | MP-12, CO-03 |
| Normal groups | Attack tokens (I-02): at most 2 foes attack one player, so groups spread across the party | I-02 |

### 13.5 Release plan (honest)

| Release | Architecture | Who can play | Gate |
| --- | --- | --- | --- |
| **R0 (today)** | Client zone runner, public channel, server-priced boss damage, client-trusted HP and foes | Private worlds, invited friends | Already live; known limits listed in §13.2 |
| **R1** | + Stage A (MP-01..05): private channels, receiver rules, sequence numbers, runner lease, server topic | Private worlds | SEC-01..08 pass on the local realm and on a **test** Supabase project (D9); MP-T4 soak |
| **R2** | + Stage B (MP-06..15): validated RPCs, bounded HP, contribution rewards, validated revive | Private worlds; Chapter II online if D14 and MP-10f are approved | SEC-09..18 pass; MP-T5 soak (≥ 60 min, four players; test spec §5); MP release gate (backlog) |
| **R3** | Stage C: an authoritative host (D10) | **Public matchmaking possible only now** | Host cost study (MP-30S), SEC-01..18 re-run against the host, a load test on a test project, owner approval of D10 |

Public matchmaking is **never** enabled by private-world test results.

### 13.6 Chapter II online: an unverified hypothesis

**The claim.** "Chapter II is off online because the live realm may lack the Chapter II schema and seed rows."

- **Source:** the comment beside `CHAPTER2_ONLINE = false` in `web/src/game/data/zones.ts`.
- **Status:** **unverified.** Nobody has inventoried the live database, and V5 did not either: the production database stays read-only and untouched.

**What must be checked** (MP-10a), on the production project, **read-only**: `select` statements only, run by the owner or with the owner's explicit approval, with the output saved to `Docs/programme/REALM_INVENTORY_<date>.md`.

1. The `vm_*` tables and their columns, compared with `web/server/schema.sql`:

   ```sql
   select table_name, column_name, data_type
   from information_schema.columns
   where table_name like 'vm_%';
   ```

2. The `vm_*` functions and their argument lists:

   ```sql
   select p.proname, pg_get_function_arguments(p.oid)
   from pg_proc p
   where p.proname like 'vm_%';
   ```

   Diff the result against the list in §13.1 and the Chapter II functions.
3. Row counts and ids for the Chapter II zones in `vm_mob_spawns`, `vm_nodes`, `vm_stations`, `vm_quests`, `vm_bosses` and `vm_flag_rules`, against `seed.sql`. The Chapter II zones are `mire`, `keep`, `waste` and `citadel`.
4. The applied migration list, if one exists (`supabase_migrations.schema_migrations`).
5. **The RLS state.** It must be checked that RLS is *on* (`select relname, relrowsecurity from pg_class where relname like 'vm_%'`). Policies are listed, not changed.

**Record for each item:**

- the query;
- the row count;
- the differences from the repository;
- who ran it, and when.

**Never on production:** writes, migrations, rehearsals or load tests. The rehearsal (MP-10b) runs on a **copy**: a test project restored from a backup, approved under D9.
