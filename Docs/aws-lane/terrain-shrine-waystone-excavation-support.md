# PROPOSAL — Shrine & Waystone Excavation Support for Veyrmarch Terrain Lane

Status: **PROPOSAL** — not yet accepted or implemented.

---

## 1. Summary

Shrines and waystones are permanent world anchors that players can discover,
activate, and fast-travel between. This document proposes rules for how the
terrain-excavation system (picks, ore tiers, seam respawns) interacts with
those anchors so that:

- Anchors are never destroyed or displaced by digging.
- The ground *around* an anchor can be excavated to reveal it.
- Discovery feeds into the existing codex / save system without new IDs.
- Co-op shared-realm sessions respect a single canonical excavation state.
- Boss-gate progression order is completely untouched.

---

## 2. Protected Anchor Volumes

Each shrine or waystone occupies a **3 × 3 × 4 block protected volume**
centred on its world position. Within this volume:

- No block may be removed by any pick, regardless of tier.
- No seam may spawn; seam-field generation must skip positions that overlap
  a protected volume.
- Collision and navigation meshes remain static.

The volume is intentionally small. One block outside it is already diggable
under normal excavation rules.

---

## 3. Diggable Surroundings & Tier Gating

The terrain that conceals an undiscovered anchor follows the same ore-tier
model used by `ORES` in `mining.ts`. Each buried anchor is assigned a
**cover tier** that determines the minimum pick required to break the
surrounding rock:

| Zone       | Cover tier | Minimum pick | Reference ore tier |
|------------|------------|--------------|---------------------|
| over       | 2          | Stone Pick   | stone / copper      |
| kingdom    | 3          | Copper Pick  | coal                |
| hunt       | 4          | Iron Pick    | iron                |
| mire       | 6          | Fangbreaker  | blackiron           |
| waste      | 7          | Soulbreaker  | graveiron           |
| mine       | per-depth  | (see §3.1)   | matches lode tier   |

These tiers mirror the `VEINS` array exactly so that a player who can crack
a zone's vein wall can also unearth that zone's buried anchors.

### 3.1 Mine Depth Rule

Inside the Lanternvein Mine, cover tier equals the value returned by
`mineTierAt(z)` for the anchor's z-coordinate. If `mineTierAt` returns null
the anchor is exposed by default and needs no excavation.

### 3.2 Excavation Hits

Surrounding blocks require **hits equal to the cover tier + 2**, matching
the `ORES[ore].hits` curve. `seamDamage` logic applies: a pick below the
cover tier deals 0 damage; at-tier deals 1; above-tier deals up to 2.

---

## 4. Discovery Flow

1. Player breaks enough surrounding blocks to expose the anchor's front
   face (at least one adjacent air block on the interaction side).
2. A discovery prompt appears: *"An old shrine, sealed behind the rock."*
3. On interaction the anchor is marked **discovered** in the codex.
4. The anchor's ID is appended to the player's save under the existing
   `miningGates` string array — the same array that tracks broken veins.
   No new save field is introduced.

### 4.1 ID Stability

Anchor IDs follow the pattern `shrine_<zone>_<index>` or
`waystone_<zone>_<index>`. Once shipped, IDs are immutable. New anchors
must receive new indices; existing indices must never be reused or
renumbered. The `broken()` helper already handles membership checks on
`miningGates` and requires no changes.

---

## 5. Co-op Shared Realm Rules

In a shared realm (multiplayer) session:

- Excavation state is owned by the **realm host's** save, not individual
  codexes. All participants see the same dug-out terrain.
- Any participant whose pick meets the cover-tier requirement may dig.
- Discovery credit is granted to **all participants present within 12 m**
  of the anchor at the moment of first interaction.
- The `SEAM_RESPAWN_SECONDS` timer (150 s) does **not** apply to anchor
  surroundings; once dug, they stay open for the life of the realm.

### 5.1 Conflict Resolution

If two players strike the same block in the same server tick, only the
first hit is authoritative. The second is silently discarded. Block HP is
stored server-side; clients predict visually but defer to the host.

---

## 6. Acceptance Checks

Before this proposal is accepted the following must be verified:

- [ ] Protected volumes do not clip into any existing seam position listed
      in `SEAMS`. A spatial audit script should confirm zero overlaps.
- [ ] Cover-tier assignments match or exceed the lowest ore tier present in
      each zone's `zoneBand().lo` so that no anchor is easier to reach than
      the zone's easiest ore.
- [ ] Existing `miningGates` saves containing only vein IDs (`v_*`) load
      correctly when anchor IDs (`shrine_*`, `waystone_*`) are also present.
- [ ] Boss-gate progression is **not** bypassed: buried anchors behind a
      boss wall remain inaccessible until the boss is defeated, regardless
      of pick tier. Excavation does not grant zone entry.
- [ ] `SEAM_REACH` (3 m) interaction distance is sufficient for the
      discovery prompt given the 3-block protected volume. If not, a
      one-block tolerance extension is acceptable.
- [ ] Co-op latency under 200 ms produces no desync in block-HP state
      during simultaneous mining by two players.

---

## 7. What This Proposal Does NOT Change

- Boss order or zone-unlock requirements.
- Ore yields, seam positions, or respawn timers.
- Pick stats, crafting recipes, or item definitions.
- The `VEINS` array or any existing vein IDs.
- Any game code — this is a design document only.

---

## 8. Open Questions

1. Should excavated anchor surroundings regenerate on realm reset, forcing
   re-discovery, or persist permanently?
2. Should the discovery prompt differ for shrines vs waystones, or share a
   single generic template?
3. Is a visual particle effect (dust, light shaft) warranted when the last
   covering block breaks, and if so, should it scale with cover tier?

---

*End of proposal.*
