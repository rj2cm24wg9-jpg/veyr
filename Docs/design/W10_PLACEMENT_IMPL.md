# WIP — W10 terrain placement and terraforming

[W10](https://app.notion.com/p/43c9e6f3587b81b1ac9dfb9533ff09d0) is unassigned and Queued at #15. Its prerequisites are W02, P04, and E02. Base: `0dc5edd55ba663520d0974d11dbf07e976c2bb55`. Reuse B3's W10 placement prep at `977bdaf`; that branch fits existing wooden floors to slopes but does not change editable terrain.

The first playable edit should restore one previously excavated surface block using a registered collected material, through a single-player transaction. Validate the target, reach, occupancy and protected bounds before consuming the item. Refresh rendering, collision and placement height from the same resulting terrain; a refused or failed edit must leave both inventory and the saved excavation intact. W03 owns shared-world authority.

W02's branch-only prototype at `456c862` can remove blocks, rebuild the terrain, and save a sparse list of removed blocks. Main has not integrated it. Restoring one block with an atomic inventory debit and reusing the resulting collision surface needs a W02-owned edit hook and a registered material agreed with P04/E02. Do not shadow the excavation store, mint a provisional item ID, or edit farming, item registry or audio files. The starter prototype does not supply authored protected bounds. No new art is needed for this checkpoint.
