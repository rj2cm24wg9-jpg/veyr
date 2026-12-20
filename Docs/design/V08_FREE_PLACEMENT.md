# V08: Free Floor

In a Single Player overworld, open **Homestead** and choose **Free Floor**. Aim with a mouse or tap the ground, rotate if desired, then place for two Wood. The preview follows the terrain without locking to the world grid. Near an existing floor's adjoining cell it aligns its edge; a red ghost or disabled Place button indicates a blocked placement. The ordinary **Floor** and other grid pieces still use the original builder.

## Audit

- **Base `cb866a3`:** the homestead already supports a world-anchored 2 m grid, piece costs, rotation, preview and terrain checks, instanced geometry, salvage, and character-owned solo persistence. Reuse the existing floor asset and controls, inventory and transaction, terrain sampling, walkable surfaces, and save loader. The existing settlement ledger stays unchanged.
- **Branch-only `58a6049`:** reviewed SETL-02 (`d017842`, happiness and farmer), SETL-03 (`e29e925`, wheat fields and timed harvest), SURV-01 (`bfafe15`, meal boons) and SURV-02 (`58a6049`, weather exposure). SETL-03 uses the same per-piece JSON and atomic inventory transaction as main, a useful pattern here. No branch-only code was imported: happiness, settlers, farming, boons, exposure, and the branch's seed/migration changes do not serve this slice. B09 remains held and the settlement-well migration stays unapplied.

## Assets (Drive-first check)

No new asset was added. Free Floor uses the existing homestead floor geometry and material, matching grid floors without changing existing homestead visuals.

The 2026-12-20 review of the Veyrmarch Master Asset Library's [VEYRMARCH_MASTER_ASSET_CATALOG.csv](https://drive.google.com/file/d/1Cvgry6wcC7ROW-NGa-PTvqMcepx46cVj/view) identified these CC0-1.0 Kenney candidates for a later art pass. They were not used here and require a Painted Dusk recolour before use under the vault rules.

- E-SURVIVAL-KIT-024 `floor` and E-SURVIVAL-KIT-049 `structure-floor`: [07 Environment/kenney_survival-kit-selected-glb.zip](https://drive.google.com/file/d/1SA2t8HMgW4GKEsuIOxVjxQP6dziBX-4o/view) ([Kenney Survival Kit](https://kenney.nl/assets/survival-kit)).
- E-HOLIDAY-KIT-035 `floor-wood`: [06 Buildings/kenney_holiday-kit-selected-glb.zip](https://drive.google.com/file/d/1L5IB5fPBo-EsmTVX5IT_5UEDwN_ibPSQ/view) ([Kenney Holiday Kit](https://kenney.nl/assets/holiday-kit)).

## Ownership, saves and later sync

- **Local ownership:** the character owns its personal floors. Floors use existing placement and salvage limits and do not join any online realm. This slice does not add shared permissions, wall/prop anchors on free floors, stacked pieces, or settlement progression.
- **Persistence:** use the existing `homestead.<charId>` JSON and the solo save snapshot. Add only an optional `free: true` marker to existing floor records; the existing world coordinates are authoritative for these floors and the old grid indices remain present. Old saves load unchanged. Inventory debit and the piece write share the same local database transaction. Terrain and world obstruction are checked by the client in this local slice.
- **Later multiplayer (design only):** scope pieces to a realm and zone with stable server-issued IDs. Authorize creation and removal against owner or explicit build permissions. Validate reach, terrain, overlap and materials on the authoritative server, then atomically debit inventory and commit the piece using an idempotent command. Clients preview locally; on acceptance, apply versioned placement/removal deltas and use a zone snapshot to reconcile on join or reconnect. Don't sync client-provided terrain or import local ownership implicitly.
