# W11 · Progression-gated prospecting prep

Proposal only, main 0dc5edd. [Test model](../../web/server/w11-prospecting-prep.test.mjs).

[E03 cc2848b](https://github.com/rj2cm24wg9-jpg/veyr/blob/cc2848b/Docs/programme/E03_ORE_TOOL_PROGRESSION_PREP.md) requires reachable exposed copper before ordinary rock. [E04 e78334e](https://github.com/rj2cm24wg9-jpg/veyr/blob/e78334e/Docs/programme/E04_DISCOVERY_CRAFTING_PREP.md) reserves copper for Mara and the sword. Propose unlocking a probe after the character successfully forges the level-2 Copper Pick. Record that craft in the same transaction and grant access to the first probe without spending more starter copper. A traded pick, discovery preview or client flag cannot substitute for that milestone. Keep starter copper and the first iron route playable without scanning.

## Main audit

Paths start at web/. src/game/data/items.ts:125–126,369,377 gives the T2 Stone Pick a path through flint, wood and fibre. Two copper seams yield six units. Four plus two wood and that pick buy the T3 upgrade at the forge. server/schema.sql:185–196,1627 already records successful crafts by recipe. Require craft_counts.recipe_copper_pick > 0, level at least 2 and the owned probe instance. A total craft count can come from unrelated recipes. The fixture assumes issuance and reads this record. It does not execute crafting.

src/game/data/mining.ts:10–30,67–74,102–115 separates tiered seams from solo rockfall loot. The T3 cellar can contain iron despite T4 ordinary iron seams. Authored coordinates are already in client data. Keep legacy finds distinct from future private W03 deposits. server/schema.sql:1356–1367 checks the world seal, tool, gather throttle and depletion. A scan should never grant ore, spend a mining hit, change exposure, bypass a seal or authorize excavation.

## Proposed scan contract for W03

- Accept only action UUID and probe instance ID inside an authenticated realm session. Resolve the character, membership, current heartbeat, validated position, zone and equipment on the server. Reject extra fields. Keep hidden placements, generating secrets and the search index off clients, including chunk snapshots, logs and broadcast deltas. Public world seeds alone cannot safely determine secret ore.
- Serialize with W03 edits and claim changes. Lock world, overlapping claims and chunks in stable key order, then character and tool. Revalidate session and read a consistent protection and depletion snapshot. Fail closed on missing coverage. Check private receipt keyed by world, character and action UUID before mutable costs. Bind operation version and tool ID. Changed input fails. A matching retry returns only the historical hint, even if the actor moved. It confers no continuing access.
- For a fresh scan require the milestone, ownership and available charge. Derive maximum depth and permitted layers from progression. Reject forbidden origin or intervening layers in production. The fixture assumes contiguous unlocked depths. Filter hidden, unspent, same-zone targets by depth, boss flag and pick power against both host and ore. Exclude protected sites, plots and restricted paths before ranking. The fixture rejects any protected cell in the closed box between endpoints. This deliberately loses some legal diagonal hints.
- Choose the nearest qualifying target within 16 cells. Return only dominant axis and near (up to 8) or far (through 16). Empty, protected and gated searches give identical null fields. No IDs, coordinates, ore names, counts or exact distances. Multiple scans can still triangulate. Evaluate stable regional hints and per-account rate limits before release.
- Charge one on hit or miss, with two starting charges and a ten-second server cooldown per character across tool swaps. Commit charge, next-use time and private receipt atomically. Reject invalid requests free. Persist pending IDs until acknowledgement and reconcile on reconnect. Keep a durable deduplication record beyond the retry window. Do not advance the public terrain sequence for a read.

## Integration checklist

1. Confirm E03 host and depth rules, E04 discovery and starter budgets per mode. Verify the craft record is trusted for legacy characters. Provide an approved recovery path where history is missing.
2. Run two clients and two DB connections against the eventual RPC. Race two IDs for the last charge, duplicate one ID, drop the response and reconnect. Inject rollback after debit. Verify one receipt and one cost on success, neither on abort, and no cross-character replay.
3. Race a scan with mining, protection changes and revocation. Check stale sessions, spoofed movement, chunk edges and protected corners. Inspect network responses and peer snapshots for leaks. Verify ordinary mining still requires legal host removal.
4. Measure repeated-scan precision, server query cost and usefulness before tuning. Verify the hint in both cameras on desktop and mobile when UI exists.

**Charlie decisions outstanding.** Confirm personal versus shared progression, probe grant versus separate recipe, legacy recovery, recharge source, range, cooldown, depth mapping, protection policy and acceptable triangulation risk.

This is a synchronous in-memory model using main's catalogue. JSON restoration simulates reconnect. It does not prove DB isolation, actual authentication, terrain secrecy or gameplay. Full implementation depends on E03/E04 and W03 authority. No assets needed.
