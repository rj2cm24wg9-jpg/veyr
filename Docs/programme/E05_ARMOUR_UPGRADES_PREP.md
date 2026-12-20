# E05 · Armour and upgrades prep

[Equipment specification](https://app.notion.com/p/43b9e6f3587b8117b905ddc54d00733b) · order 31 · Astra · main `f74a89b7f826fc4d5ef77f038c3d61a78fc218ea`

The [test fixture](../../web/src/game/play/e05-armour-upgrades-prep.test.ts) separates two main-data checks from seven proposal tests. [E04](https://github.com/rj2cm24wg9-jpg/veyr/blob/e78334ee99f6e4f94555aa7e1326720b109fd6a0/Docs/programme/E04_DISCOVERY_CRAFTING_PREP.md) identified a helper that can spend inputs without adding a second unique. E05 therefore models upgrading a particular owned instance in place. No catalogue, save, gameplay or schema changes. No assets needed.

## Main audit

Paths below are relative to web.

| Area | Evidence and consequence |
|---|---|
| Five slots | src/game/data/items.ts 88–94 and src/game/play/gear.ts 4–36 use head, chest, hands, legs and feet. src/game/rules.ts 142–152 and server/schema.sql 787–795 replace the matching slot. Repeating equip leaves the piece worn. The fixture adds an explicit unequip operation. |
| Identity | src/game/content.ts 5 exposes PLAY_ITEMS, including home gear. src/game/data/items.integrity.test.ts checks catalogue references. server/schema.sql 66–75 keys inventory by character and UID, with a separate uniqueness rule for soulbound definitions. Two ordinary copies can share a definition. |
| Persistence | server/schema.sql 325–329 and src/net/realm.ts 11 carry uid, def, count, equipped and mod. No rank or durability fields are present there. The old import in server/schema.sql 1003–1014 groups definitions and restricts allowed goods. It cannot preserve per-instance upgrades. src/net/solo-save.ts 1–14 describes write timing and retries. |
| Appearance | The five-letter peer code conveys visual styles. Grave Iron looks like Black Knight in this code, and Silver looks like Steel. Trailrunner Boots look like Houndhide without its set tag. Never reconstruct a saved definition, instance, or bonus from that code. |
| Bonuses | src/game/data/items.ts 560–562 and src/game/Game.ts 1458–1472, 4455, 4936 and 6211 implement full Houndhide and Black Knight effects. Server boss damage checks the five Black Knight IDs at server/schema.sql 2444–2447. Main's set helper counts entries, so validate unique equipped slots before deriving bonuses. |
| Modifiers | Sturdy and Fleet are defined in src/game/data/items.ts 575–576. Body armour contributes defence separately from blocking. The fixture excludes off-hand shields and trinkets from body slots, preserves modifier identity and includes Sturdy defence. It does not simulate every modifier or combat interaction. |

The catalogue test covers nine five-piece families including Bronze, Silver and Gilded home gear. Only Houndhide and Black Knight carry the current five-piece effects. Matching appearance cannot safely identify a partial set.

## Proposed rules for review

**Identity and equipment.** Keep the existing definition ID and instance UID through equip, removal, repair and upgrade. Keep the original catalogue tier, soulbound status and enchantment. Store upgrade rank independently. Equip clears only the matching body slot. Explicit unequip targets the exact worn UID. Recalculate bonuses from distinct functioning slots after every change. Dyes and cosmetic overrides may change appearance only.

**Rank and repair pricing.** Trial a workbench requirement and condition from 0 to 100. Begin legacy pieces at rank 0 and condition 100. Each step requires full condition. Each rank adds one defence to that piece.

| Step | Fibre | Leather | Cumulative defence gain |
|---|---:|---:|---:|
| 0 → 1 | 2 | 1 | 1 |
| 1 → 2 | 4 | 2 | 2 |
| 2 → 3 | 6 | 3 | 3 |

Repair to full for one fibre per started 25 missing points plus 1 + rank leather. Refuse full-condition repairs. A broken piece stays owned and can remain visually worn but contributes no body defence or set credit until repaired. Reject equipping a broken piece. Fibre nodes and deer drops supply repeatable inputs (src/game/data/world.ts 17 and 134). No mandatory one-time boss drop. Wear rate, armour-class pricing, service location and late-game economy remain open.

**Set identity.** The full bonus replaces the partial bonus. Values in the last column preserve main's existing effects.

| Set | 0–2 pieces | 3–4 pieces proposed | 5 pieces |
|---|---|---|---|
| Houndhide | Baseline | +10% stamina recovery | +25% stamina recovery |
| Black Knight | Baseline | 15% lower block stamina cost | 50% lower block cost and +15% damage |

The fixture checks every split of these sets. Houndhide retains its recovery advantage at 29 base defence. Black Knight offers blocking and damage at 46. Grave Iron provides 79 defence without inheriting Black Knight's bonus. A fully upgraded Leather suit reaches 27 defence for 60 fibre and 30 leather, above unmodified Iron at 24 and below Steel at 35. This is a comparison of raw stats. Validate damage reduction, resource time and play styles before accepting the prices. Review separate niches for light, medium, heavy and magic equipment before catalogue expansion.

## Proposed save and replay contract

1. Version the equipment record. Add bounded integer rank and condition with defaults for existing instances. Check duplicate UIDs, duplicate equipped slots, duplicate soulbound definitions, unknown IDs and invalid quantities before loading. Preserve the original save for recovery on failure. Validate transfers through storage, trades and drops separately because destination UIDs can change.
2. Persist a UUID per logical intent and the expected equipment revision before sending. Scope the receipt to the authenticated character and action UUID. Bind operation, target UID, revision and any future cost schedule version. Recheck ownership and permission. Return an exact matching receipt before mutable checks. Reject changed payloads and stale new requests.
3. Under a character lock, validate station, condition, cap, cost and available stock. Commit material debit, per-piece change, revision and receipt together. On failure keep the original state. Reconcile lost acknowledgements by UUID after reconnect. Never apply an old receipt as a second charge or overwrite newer equipped state.
4. Test real solo persistence around delayed writes, interruption and reload. Repeat on two independent realm connections with duplicate requests, simultaneous actions on one UID, trade during repair, inventory shortage and rollback. Check boss damage and client bonuses agree. Inspect distinct pieces, dyes and cosmetic overrides in both cameras on desktop and mobile when visuals change.

## Verification and limits

From web, Node 24.22.3 ran the following commands.

- `node --test src/game/play/e05-armour-upgrades-prep.test.ts` passed 9/9. The first full-suit trial had only 40 fibre. The corrected fixture supplies exactly 60 fibre and 30 leather and asserts both balances reach zero.
- `node --test src/game/play/gear.test.ts src/game/data/items.integrity.test.ts src/game/rules.test.ts src/net/solo-save.test.ts server/rpc.test.mjs server/exchange.test.mjs` passed 230/230.

The prototype uses cloned in-memory state, JSON round trips and one character's receipt map. Production equip and appearance helpers run directly. Durability loss is supplied as fixture state. No new upgrade RPC, durable migration, independent transaction race, browser session, visual fitting or balance playtest was verified.
