# S03 · Cookie first boss pilot prep

Proposal for main 0dc5edd. Full S03 needs S02 and the playable E08 pilot. [E08 at e1438dc](https://github.com/rj2cm24wg9-jpg/veyr/blob/e1438dc/Docs/programme/E08_TIER_PILOT_PREP.md) demonstrates the starter gate with rules and fixtures. Its playable checkpoint remains open.

The [temporary-table test](../../web/server/s03-first-boss-pilot-prep.test.mjs) separates shared realm access from personal fighter grants. Cookie opens the material, recipe and deposit permissions once per realm. A personal grant records boss credit without turning in q_cookie or overwriting earlier quests.

## Current behaviour and open decision

On the pinned base, web/server/schema.sql:2456–2482 writes the world flag and uses vm_grants to pay each eligible character once. The default pool includes hitters and nearby active members. Fight mode additionally applies vm_boss_eligible. Preserve these policies. server/rpc.test.mjs:331 already exercises shared HP and payment. The proposed receipt covers a lost response to a specific action, including when the character subsequently dies.

The seal check at schema.sql:1359 and data/world.ts iron_0 and iron_1 apply to specific deposits. Keep the T4 tool check independent. Other sources of iron remain valid. The test's cookie_alloy and recipe are symbolic permissions pending E08 selection. The pick represents a personal grant. No new catalogue entries or free stacks are proposed.

**Absent player risk.** The boss quest check at schema.sql:899 reads a personal grant. In data/quests.ts:89–100 q_bell precedes q_cookie and q_gate follows it. A returning nonparticipant can inherit world access yet remain stuck. The fixture preserves that distinction. Proposed fix for review during implementation: offer a separate, once-only NPC witness step after prior objectives and verified realm victory. Count it for the quest only, never for loot, XP or kill statistics. Test both quest paths before release. Do not auto-complete the quest on join.

## Proposed integration contract

1. Keep the authenticated hit path. S02 supplies authoritative combat results. Add a versioned hit wrapper with existing hit arguments plus action_id UUID and expected_fight integer. Only the server can call internal resolve_victory(world_id UUID, boss_id text, fight integer, actor_id UUID, action_id UUID). Reject stale fights, invalid membership or session and unverified lethal damage. Resolve the boss slot from server data.
2. Lock the world, encounter, member and character rows in ascending character ID, then inventory rows in stable ID order. All death, reset and reward paths must follow this order. Recheck eligibility under lock. Death committed first cancels that actor's pending blow. An already eligible downed contributor may still receive credit for an ally's kill, subject to world policy. A committed kill survives subsequent death.
3. Proposed boss_receipt(world_id, action_id, actor_id, payload_hash, result, seq) has primary key (world_id, action_id). Persist the UUID before submission. Bind canonical actor, boss, fight and hit inputs, excluding rotating session credentials. After authentication check the receipt before mutable combat checks. Reject changed inputs and replay the original response on a match. The fixture compares JSONB directly and assumes one encounter per tier.
4. Insert boss_victory(world_id, boss_id, fight, action_id, seq) once per (world_id, boss_id). Only a new victory advances the ordered frontier and inserts realm_access(world_id, feature_id, source_boss) keyed by world and feature. Enforce permissions in gather and craft RPCs alongside normal costs and station checks. Preserve vm_grants(world_id, boss, character_id) for personal entitlements. Commit grants, inventory, XP, flags, receipt and ordered outbox entry together. A different action against a cleared boss returns already cleared without repeating effects.
5. Publish world, sequence, boss and unlocked IDs after commit. Keep personal deltas private. Ignore duplicate sequences, request missing events on a gap and replace from an authenticated snapshot plus watermark when history expires. Reconcile pending UUIDs on re-entry before issuing new hits. Never replay payouts from notifications.
6. Use additive, versioned migration behind a capability check. Preserve old RPC signatures, flags, quest stages and grant IDs. Backfill realm access only from verified victory flags, without minting personal grants. Reconcile noncontiguous legacy victories before enforcing strict order. Keep legacy saves readable and disable the new entry point on rollback without erasing receipts.

## Approved order and boundaries

1 Cookie, 2 Bram, 4 Rusk, 5 Boe, 7 Reedbound Herald, 9 Vaskra, 11 Finlay, 12 Musterer, 13 Keeper of Last Toll, 14 Grave King, 15 Stevie (final and hardest). Leave 3, 6, 8 and 10 unnamed here. The fixture checks ordinal predecessors only. Cookie needs no later boss. All Stevie preparation must be obtainable through 14, with exclusive post-victory access reserved for afterward.

## Implementation acceptance

PGlite runs one connection. Promise.all queues submissions and the death tests exercise both serial orders. Temporary rows survive a client view rebuild only within that connection. These tests cannot prove contention, durable restart, live session handling, full quest evaluation, actual crafting, boss difficulty or gameplay.

- Use two browser contexts and independent PostgreSQL connections on an isolated implementation build. Start before Cookie, verify locked recipe and sealed nodes with a strong pick, then verify both after victory and reject a weak pick. Check both cameras, quest prompts and the next gate.
- Synchronize lethal blows with a barrier. Race death in both orders, retry the same UUID after dropping the response, change its payload, reset the fight and inject failure after grants. Verify one world transition, one payment per eligible fighter, unchanged unrelated quests and no sequence gap.
- Repeat with one absent, a disconnected contributor, both eligibility modes and another realm. Restart, reconnect, recover a missed broadcast and compare flags, inventory, quest stages and receipts. Verify the agreed catch-up path without repeat loot. Exercise legacy saves and reject skipped bosses through the final encounter.

No assets required. No live migration or S02 implementation in this slice.
