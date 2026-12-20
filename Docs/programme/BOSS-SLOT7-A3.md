# Boss slot #7 — encounter proposal

Base: `f74a89b7f826fc4d5ef77f038c3d61a78fc218ea`. **PROPOSAL — The Reedbound Herald**, a masked marsh watcher, at the Mire interior transition before the Keep approach. S01 places slot #7 in Tier 7 Layer 3, with Tier 8 gated Layer 3 deposits as a separate progression decision. Neither the identity nor the gate is approved here.

Proposed solo HP: 1,300, between the approved 1,100 HP Bellows Warden (#6) and 1,500 HP Finlay (#11). The proposed one-time drop is **Herald’s Reed**, a soulbound trophy with no progression function in this draft.

## Placement and scope

- [S01 placement audit](https://github.com/rj2cm24wg9-jpg/veyr/blob/f0e4534b18144c2ece1c50898f5bbc2b586dfe67/Docs/programme/S01-boss-order-A3.md): Tier 7 Layer 3, Mire interior before the Keep approach. Preview uses local coordinates (13, −129), off the causeway, before the existing Keep portal at (0, −138). This is not a confirmed production arena.
- [Spec 05](https://app.notion.com/p/43b9e6f3587b81069371ea5b2fa581fd) calls for 15 main bosses, one-time rewards and material access advances coordinated with tiers. It does not approve a slot #7 name or item. [S05](https://app.notion.com/p/43c9e6f3587b810481e4f9c4e69d9264) is **Queued**, order **48**, needs **S04 / S03 / W06 first batch**, paired with E08/W06. No tracker write.
- Since `cb866a3`, this base changed solo database messaging only. Slot #3, B2 slot #4 and the Bellows Warden #6 work are on separate branches. There is no reusable unregistered-boss start hook on this base. Like #3, this proposal leaves `Game.ts` alone and uses a local-only adapter for review; B2 already edits that file. **The published branch does not start the fight by itself.**

## Fight

| Phase | Rules |
|---|---|
| Silent Watch | A 1.08 s locked thrust marks its 6 m × 1.9 m forward lane (26 base damage). Exit its lane, dodge through the hit, or face the Herald and guard. The existing guard rule parries during its first 0.22 s plus the parry bonus; the callback staggers the Herald for the existing 1.3 s. No custom defence system. |
| The Drowned Answer (≤70%) | One reinforcement wave: one Drowned for 1–2 fighters, two for 3–4. Adds grant no preview XP or loot. Thrust recovery drops from 1.20 to 0.95 s. |
| High Water (≤36%) | An independent pool locks the target’s position, filling its marked 2.8 m radius for 1.7 s before striking once for 28 base damage. The pool is unblockable but uses the existing dodge iframes and may overlap the thrust warning. The interval is 5.6 s while there is a target. |
| Flood Crest (≤15%) | Thrust rest drops to 0.64 s and pool interval to 3.8 s; neither warning or damage changes. |

The standard party HP multiplier (`0.6` per additional fighter) gives 1,300 / 2,080 / 2,860 / 3,640 HP. The proposed pressure step up from #6 is the overlapping pool and wave; the Herald has lower HP than Finlay and fewer attack patterns. This is a design rationale, not a measured difficulty ranking.

## Registration and decisions — do not apply

`vm_boss_reset`, `vm_encounter_join` and `vm_boss_hit` require a matching `vm_bosses` row. Hosted owns shared HP, eligibility, flags and grants; solo uses the same schema with generated seed data. The review adapter only runs in a development solo realm, gives no rewards, and clears when leaving the zone/session. The live client registry, world flags, seed, migrations, portals and quests are unchanged.

If Charlie approves, add the item/client catalogue entry, then register the boss using the same client factory and generated solo/hosted catalogue; validate the existing RPCs, runner transfer, disconnect/rejoin, and atomic payout before attaching a material gate. These are proposed row values, not executable changes:

```text
vm_item_defs (id, name, kind, stack, damage, tier, slot, moveset, heal, soulbound, defence, rarity, value, family)
('trophy_slot7_herald_reed', 'Herald’s Reed', 'key', 1, 0, 7, 'none', '', 0, true, 0, 'unique', 0, '')

vm_bosses (id, name, zone, x, z, r, reach, hp, scale, xp, crowns, rewards, flag)
('slot7', 'The Reedbound Herald', 'mire', 13, -129, 12, 26, 1300, 0.6, 0, 0, '[["trophy_slot7_herald_reed",1]]', 'slot7')
```

Approve identity, arena and tuning; confirm item/reward and any XP/crowns (zero proposals above); approve a compatible solo seed and hosted rollout separately. The Tier 8 deposit, prerequisites, flag consumption, and catch-up/reload behaviour are separate decisions. No migration, seed or gating change is included or applied; Stevie’s retune remains on its own branch, NOT APPLIED.

## Assets

Drive-first search found Polyfork’s Swamp Butcher/Bog Fiend and Vinish’s Swamp Witch/Bog Monster. No file-specific CC0 evidence was found in the checked listings/register; none was imported. A targeted search in the Meshy character and Meshy stuff folders returned no matching Mire/swamp/bog/reed/marsh name. Preview uses the shipped KayKit hooded rogue (`models/adv_rogue_hooded.glb`) and existing compatible animations from `models/adv_knight.glb`; both are credited to Kay Lousberg and CC0-1.0 in `Docs/art/ASSET_REGISTER.csv`. Existing Drowned art and the shared telegraph decals are reused. No asset creation or Blender conversion was needed.

## Verification

- `npm test`: 1,929 passed, zero failures or skips; focused rules test: four passed. `npm run build` (including TypeScript) built in 24.57 s and contained no preview hook or model reference from this encounter. `npx tsc --noEmit -p .` also exited 0 with the local adapter installed. `npm run seed` produced no tracked server changes.
- Playwright checked a detached main baseline (no encounter) and the development branch with a temporary solo adapter, each at 1280×720 desktop and 844×390 emulated touch. The fight check used fixed-step debug-assisted strikes and invulnerability. It asserted the attack/phase sequence, overlapping pool and thrust, enrage, victory with no flag/server boss state/loot/XP, solo versus simulated three-fighter HP/add counts, and preview cleanup on zone exit.
- Evidence: `/home/ubuntu/veyr-a3-slot7-evidence/{before,after}/`; inspected `desktop-overview.jpg` and `mobile-overview.jpg`. The reversible `local-Game-adapter.patch` and `slot7-mechanics.mjs` are in the same directory, not in the branch. To replay, apply the patch only in the development worktree, run Vite there, and run the script with `--url http://127.0.0.1:<port>/ --out <directory>` (add `--mobile` for emulated touch; use `--baseline` on unmodified main). Remove the patch after checking.
- Unverified: live placement and shared/hosted combat, real co-op party locking and runner transfer, physical mobile, unassisted dodge/block/parry timing, actual payout/unlock/reload, and difficulty relative to other bosses. No PR or deployment.

Drive distribution: plain-text copy in the programme vault; the handoff records the link and download check.
