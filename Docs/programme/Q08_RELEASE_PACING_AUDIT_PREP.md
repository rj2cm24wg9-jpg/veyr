# Q08 · Release and pacing audit prep

[Tracker 52](https://app.notion.com/p/43c9e6f3587b81d9bac7ed757dd8ee00) · [Release spec](https://app.notion.com/p/43b9e6f3587b81a085b9e66a38efe04d) · [Prototype](../../web/server/q08-release-pacing-audit-prep.test.mjs)

Pinned main fd3d556. V14 remains a prerequisite for the V15 release audit. Count stable definition IDs separately from acquisition paths, quantities and player copies. The 100–200 hour goal requires recorded runs.

## Catalogue evidence

Run from web with `node --test server/q08-release-pacing-audit-prep.test.mjs`. Node imports the game data directly. The audit reads runtime exports without writing a save. Counts apply to this build only.

| Scenario | Unique IDs with a modelled source | Progression result |
| --- | ---: | --- |
| Ashenhollow truth | 183 | Mercy excluded, all seven main quest IDs reached |
| Ashenhollow mercy | 183 | Truth excluded, all seven reached |
| Union of both runs | 183 | Overlapping rewards counted once |
| Skip optional quests, retain required ancestors | 183 | Both Ashenhollow choices skipped, seven reached |
| Remove Boe's red collar from all sources | — | Collar, Causeway, Keep and Wasteland blocked |

184 definition IDs across ITEMS and BASE_ITEMS match PLAY_ITEMS. Village Wool is a starting grant (web/server/schema.sql:970–971). Fists is the unarmed fallback (2436), excluded from obtainable inventory. Deduplicate by stable ID, including repeated acquisitions. Reject conflicting definitions. Inspect raw data before map construction for overwritten keys and review distinct IDs representing the same design before accepting release totals.

**183 is an optimistic source count.** Seed shops, positive loot, caches, boss rewards and starting cloth. Iterate gated nodes, seam drops, recipes and quest rewards until no new IDs or quests appear. The model checks tool power, ingredient presence, town station types and item and quest prerequisites. It assumes access to all areas, bosses, levels, seals and home stations, enough currency and repeat supplies. It mixes solo and realm sources. It does not prove a quantity-feasible route or count the planned Notion catalogue. At V14 rerun per mode and seed with stock depletion, station discovery, gates and actual purchase costs. Trace every unresolved ID back to its source and reconcile aliases with the approved catalogue.

**Skip risk.** web/src/game/data/quests.ts:127,161 makes non-main q_oath a prerequisite of main q_causeway. A literal main-only filter stalls. Preserve the dependency in guidance. Lines 63–67 describe client-side exclusions. Verify both choices against server state after simultaneous starts and reload. The shared q_wolves fixture counts two leather per eligible character once and one distinct definition overall. Repeat with two real clients, dropped replies and reconnect. Inspect actual inventories and durable grants. Do not infer server idempotency from an audit ledger. The linked Names Beneath the Bell story requires separate future coverage when implemented. No S07 or B09 changes.

## Save compatibility gate

The JSON preflight models the stack shape in web/src/net/realm.ts:11 and a simplified completion list. It defaults an absent modifier to null, preserves equipped IDs and extra fields through two loads and flags duplicate UIDs, invalid counts, unknown definitions or conflicting branches. These are synthetic records. The actual legacy path in web/src/net/solo.ts:263 onward opens the prior store and dumps its database.

Before release, take read-only copies from every supported schema generation. Compare original, upgraded and second-reload inventory quantities, equipment, position, quest steps, flags, shared grants and play clock. Exercise interrupted writes, full storage, offline return and failed imports. Preserve the original for rollback. Quarantine unresolved IDs for review before resaving. Include solo and co-op, both choices, missing items and optional skips.

## Accessibility gate

Static triage found language and title metadata. **Open finding** in web/index.html:5 — maximum-scale=1 and user-scalable=no request restricted zoom. Test actual browser behaviour and resolve the restriction before sign-off. The test reports this known issue even when the scanner passes. Game.ts:406,5541–5550 contains reduced-motion handling for bob and shake. Runtime effectiveness remains unverified.

- Desktop and mobile, both cameras: verify 200% zoom, text scaling, contrast, non-colour cues, readable prompts and touch targets without obscured controls.
- Complete menus, inventory, dialogue choices, combat and save recovery with keyboard only. Check focus order, visible focus, modal escape, remapping and screen-reader labels and announcements.
- Check reduced motion, camera shake, flashing, subtitles and equivalent visual/audio cues. Record browser, device, assistive technology, build, reproduction steps and inspected screenshots or traces. Require retest of each finding.

## Pacing evidence

**Recorded qualifying runs supplied to this audit: zero.** No observed completion time or release verdict. Test execution durations measure engineering work only. The scenarios below are sensitivity estimates for 15 planned chapters. Each chapter allowance includes mandatory travel, gathering, combat, retries and story. Optional exploration is added once per run.

| Scenario | Hours per chapter | Required hours | Optional hours | Total vs 100–200 h |
| --- | ---: | ---: | ---: | --- |
| Fast | 5 | 75 | 10 | 85, short |
| Middle | 8 | 120 | 30 | 150, in range |
| Slow | 12 | 180 | 40 | 220, long |

Confirm whether the target applies to required or typical play. Without optional time the range implies 6 h 40 min to 13 h 20 min per chapter on average. Do not use optional grind to conceal a short required route.

Collect fresh-start to ending runs with build, source log, mode, seed, experience, route, branch, chapter splits and pause/idle minutes. Count active wall time once per party, including genuine retries. Deduplicate reconnect intervals. Report incomplete runs and stalls separately. Compare median and spread by solo/co-op, optional skip and exploration cohorts against inclusive limits. Review outliers at item and boss gates. Require V14 content freeze, browser and save evidence, accessibility retests, regression CI and release-owner verification before closure. No live or visual checks performed here. No assets needed.
