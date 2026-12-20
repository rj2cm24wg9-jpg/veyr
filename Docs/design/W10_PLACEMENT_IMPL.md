# WIP — W10 terrain placement and terraforming

[W10](https://app.notion.com/p/43c9e6f3587b81b1ac9dfb9533ff09d0) is unassigned and Queued at #15. Its prerequisites are W02, P04, and E02. Base: `0dc5edd55ba663520d0974d11dbf07e976c2bb55`. Reuse B3's W10 placement prep at `977bdaf`; that branch fits existing wooden floors to slopes but does not change editable terrain.

The first playable edit should restore one previously excavated surface block using a registered collected material, through a single-player transaction. Validate the target, reach, occupancy and protected bounds before consuming the item. Refresh rendering, collision and placement height from the same resulting terrain; a refused or failed edit must leave both inventory and the saved excavation intact. W03 owns shared-world authority.

W02's branch-only prototype at `456c862` can remove blocks, rebuild the terrain, and save a sparse list of removed blocks. Main has not integrated it. Restoring one block with an atomic inventory debit and reusing the resulting collision surface needs a W02-owned edit hook and a registered material agreed with P04/E02. Do not shadow the excavation store, mint a provisional item ID, or edit farming, item registry or audio files. The starter prototype does not supply authored protected bounds. No new art is needed for this checkpoint.

## Proposed owner hook (not implemented)

`web/src/game/systems/w10-placement.ts` exports `planW10Placement(site: W10Site, request: W10Request): W10Plan`. Preview runs it against the current snapshot and shows refusals; it never reserves stock. Floors use W10's existing five heights (centre and rotated corners), support at those same positions and existing wooden-floor price/fit. Existing Homestead plot, snap and overlap checks still apply. Fill only restores an existing removed block; lower removed layers must be filled first. A refusal has empty debit and refund; a successful placement debits once and generates no refund. Removal/salvage is not part of this hook.

Proposed Game/W02 and solo-backend interfaces (identifiers and types are proposals for the file owners):

```ts
type W10FillIntent = { block: W10Block; expectedRevision: number };
type W10TerrainSnapshot = { removed: readonly W10Block[]; revision: number };
type W10FillResult =
  | { ok: false; reason: string }
  | { ok: true; terrain: W10TerrainSnapshot };

// Game owns the session check and captures the current player/occupancy inputs.
function commitW10Fill(intent: W10FillIntent): Promise<W10FillResult>;
// W02 owns patch membership, canonical block bounds and surface queries.
function w10BlockVolume(block: W10Block): W10Volume | null;
function w10FloorSupport(x: number, z: number): { y: number; supported: boolean };
// A trusted, short-lived context derived by Game/W02, not UI-supplied.
type W10FillContext = {
  worldId: string; characterId: string;
  site: Omit<W10Site, "available">;
};
// Solo backend owns the save and inventory transaction.
function fillExcavation(context: W10FillContext, intent: W10FillIntent): Promise<W10FillResult>;
```

1. Game permits previews and commits only in a live Single Player overworld session with the W02 patch loaded; recheck session/character/zone at confirmation. W02 resolves the targeted block within its editable patch, canonical world-space bounds and current revision. Pass authored protected AABBs (including boundary contact) and current occupied volumes, including the player and placed structure collision; do not substitute W02's prototype always-false protection hook. Floor support must come from the edited collision surface, not pre-cut base height.
2. Serialize edits through the existing solo save queue. In one DB transaction read the current removed list and revision plus the active character's stock, reject stale revision, and replan against the authoritative snapshot and the trusted site. Use the approved catalogue item and cost from P04/E02 configuration, never from the intent. Debit the exact returned stock and persist the removal-list replacement plus incremented revision together; on any error roll back both. Only return success with the committed state. If a refused edit or failed transaction occurs, do not publish a mesh change or run a compensating refund.
3. Keep `excavation.v1.<world UUID>` as the existing JSON array; add an optional `excavation.revision.v1.<world UUID>` metadata value, defaulting to zero for prior valid saves. W02 cut and fill must increment it under the same queue. Validate saved coordinates through W02 on restore. No migration, parallel terrain store, or duplicate debit state. After commit, install the returned snapshot for the still-active world, rebuild collision and mesh together, then invalidate affected placement footprints.
4. Hosted realms must not call these solo hooks. W03 must separately define server-owned protected bounds, reach/occupancy checks, stock and edit transactions, ordered revisions/deltas, deduplication and resync. Never trust a remote edit's client-supplied bounds or support samples.
