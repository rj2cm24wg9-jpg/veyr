# Boss slot #3 — encounter proposal

Base: `cb866a3fe6b39af73717a909012827a72ee5b993`. Charlie approved the known bosses' positions; no slot-3 identity was found in [spec 05](https://app.notion.com/p/43b9e6f3587b81069371ea5b2fa581fd), [S01](https://app.notion.com/p/43c9e6f3587b81529002d0ae4dec2818), or [S03](https://app.notion.com/p/43c9e6f3587b81c09cebd4fe34f21c15). S01's audit suggests the Kingsroad/Harrenvale transition between the Green Gate and the hunt, fought with Tier 3 Layer 1 gear, then opening gated Tier 4 Layer 2 access. This is not an implemented order or gate. `over_kingdom` checks `gate`; `kingdom_hunt` has no boss flag (`web/src/game/data/zones.ts:97–99`).

**PROPOSAL — The Kingsroad Sentinel**, an armoured road guardian. Position and title are placeholders. Target 660 solo HP (Bram 600; Boe 720), readable single attacks, one reinforcement wave, then a quicker finale. Approximate tuning, not a measured difficulty ranking. The proposed one-time unique drop is the **Sentinel's Signet**, not needed to enter or defeat the encounter or for mandatory recipes.

## Registration and approval

An arena boss needs a `BossDef` in the live registry, a factory loaded with the arena zone, and matching `vm_bosses` data. `vm_boss_reset` and `vm_encounter_join` size the realm pool; `vm_boss_hit` prices strikes and grants rewards. Solo PGlite uses the same server contracts. Unknown boss IDs cannot be made authoritative through a client factory alone. The preview must not register a server boss, write a kill flag, or pay inventory, XP or crowns.

After approval only: register the final identity/factory with a confirmed arena and add a generated `vm_bosses` row. Draft values: ID `slot3`, zone `kingdom`, world centre `(3060, 132)` pending placement review, radius 13, hit reach 28, HP 660, party scale 0.60, XP 800, crowns 170, rewards `[["key_slot3_signet",1]]`, flag `slot3`. Draft `vm_item_defs` row: ID `key_slot3_signet`, name Sentinel's Signet, kind `key`, stack 1, damage 0, tier 0 (not an equipment/recipe prerequisite), slot `none`, empty moveset/family, heal/defence/value 0, rarity `unique`, soulbound true. Final item behaviour/appearance needs separate approval. Once placement and item data are reviewed, approve seed regeneration, solo upgrade and hosted data rollout as a single compatibility change. Any Tier 4 gate is a separate decision with E01/E08/terrain owners; no portal, quest, seed or migration change here.

## Asset search (Drive first)

The owner-supplied Meshy [Bronze Sentinel animated candidate](https://drive.google.com/file/d/1O4ic3hsIHbKsVLM3X5nSnX-SUjVh51ye/view) fits the theme; [Bell Warden](https://drive.google.com/file/d/1g5hVLlEoKq40CtY7HaQf7Lm4Uadh5lOY/view) is an alternative from the vault. Neither listing supplies file-specific licensing metadata. Do not import either on the basis of its name: confirm Meshy CC BY 4.0 attribution and export rights with Muse, or obtain Bell Warden's actual source licence. No binaries imported. Use the existing KayKit Adventurers knight as temporary preview art (Kay Lousberg, CC0 1.0; `Docs/art/ASSET_REGISTER.csv`, `models/adv_knight.glb`).

## Mechanics and preview boundary

- Phase 1 locks a 5.8 × 2.9 m sweep for 1.1 s; the sweep uses standard directional block/parry and dodge iframes. At 66% HP, one non-respawning reinforcement appears for one or two fighters, two for larger parties. At 32%, the boss alternates its sweep with a 2.4 m rupture circle shown for 1.6 s; leave the circle or dodge it rather than block it. At 15% HP, recovery shortens to 0.55 s. Base pool preview: 660 / 1,056 / 1,452 / 1,848 HP for one through four fighters. Party sizing here is simulated, not hosted multiplayer evidence.
- The branch contains an unregistered boss implementation and no world entry point. A local solo development adapter can exercise the actual player combat and HUD without a boss row or payout. Publishing that adapter requires a shared-file exception: both the Bram and Grave King branches also touch `Game.ts`, though their changes do not overlap the new adapter's lines.
- [S05 · Boss and tier batches](https://app.notion.com/p/43c9e6f3587b810481e4f9c4e69d9264) is Queued, Order 48, Needs S04, S03 and W06 first batch, paired with E08/W06. No tracker writes; this slice does not clear the material unlock, co-op or reload gates.

## Verification

- Local debug-assisted Playwright runs passed on desktop 1280×720 and emulated mobile 844×390. Main did not spawn a slot-3 boss on entering the Kingdom. With the local adapter applied, both runs exercised the sweep, phase-two add, rupture, enrage and victory; the preview left inventory, XP, realm flag and encounter state unchanged. A second preview simulated three fighters and checked 1,452 HP, two reinforcements and cleanup when leaving the zone. Screenshots: `~/veyr-a3-slot3-evidence/{before,after}/`. The adapter and script are preserved in that evidence directory but are not needed by or present on the published branch.
- Not verified: player timing for dodge, block or parry; physical mobile; live placement, hosted co-op, handoff/reconnect, material unlocks, unique payout and comparative difficulty.
