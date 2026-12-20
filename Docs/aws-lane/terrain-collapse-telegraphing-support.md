# Collapse Telegraphing Support

Support document for the primary (terrain) lane.
Covers readable warning signs before excavated terrain collapses, audio/visual
cues, fairness constraints, and interplay with the existing mining model.

All references point to `web/src/game/data/mining.ts` (read-only).

---

## 1. Grounding in the Mining Model

### 1.1 Ore Tiers and Hit Counts

`ORES` defines per-ore `tier` (2–7) and `hits` (3–7).
Higher-tier seams require more strikes (`seamDamage` returns 0 when `pickTier < ORES[ore].tier`).
Collapse telegraphing must scale with these values: a 3-hit stone seam
destabilises faster than a 7-hit graveiron seam.

### 1.2 Seam Geometry

Each `Seam` carries `x`, `z`, `zone`, and a `face` boolean that marks wall-facing
orientation. The mine tunnel shape is procedural (`mineCenter`, `mineWidth`).
Collapse zones should derive from the same functions so cracks align with walls.

### 1.3 Vein Walls

`VEINS` are one-shot breakable walls gated by `veinRefusal` (pick tier check).
Breaking a vein is irreversible (`broken` helper, stored in codex).
Collapse telegraphing around veins must fire *before* the wall breaks, not after.

---

## 2. Visual Cue Phases

**PROPOSAL** — Three-phase visual telegraph tied to structural integrity:

| Phase | Trigger (% integrity remaining) | Visual |
|-------|--------------------------------|--------|
| **Hairline** | ≤ 60 % | Thin crack decals on ceiling/walls near the seam |
| **Fracture** | ≤ 30 % | Wider cracks, small dust-particle emitter, slight camera nudge |
| **Imminent** | ≤ 10 % | Pulsing red-tinted cracks, heavy dust, loose pebble particles |

Each phase must be distinct at Low-tier graphics (no shader-only effects).
Crack decals should use solid-colour atlas sprites readable without normal maps.

---

## 3. Audio Cue Phases

**PROPOSAL** — Matching audio telegraph:

| Phase | Sound |
|-------|-------|
| Hairline | Single quiet stone-creak, played once on entry |
| Fracture | Periodic rumble loop (≤ 2 s interval), stereo-panned toward collapse origin |
| Imminent | Louder rumble + falling-gravel one-shot every ~1 s |

All cues must be mono-compatible for single-speaker mobile devices.

---

## 4. Structural Integrity Model (Interface Points)

**PROPOSAL** — Integrity is owned by the terrain lane. This section defines the
contract the telegraphing system reads:

- `integrityAt(x, z): number` — returns 0–1 normalised integrity for a tile.
- Integrity drops when a neighbouring `Seam` is depleted (see `SeamState.left`
  reaching 0 and `SEAM_RESPAWN_SECONDS` beginning its countdown).
- Integrity also drops when a `Vein` wall is broken (`broken()` returns true).
- Mine-interior tiles use `mineWidth(z)` to weight edge tiles as less stable
  than centre tiles.

The telegraphing system subscribes to integrity changes; it never mutates them.

---

## 5. Fairness: No Unavoidable Deaths

**PROPOSAL** — Hard rules for the collapse window:

1. **Minimum escape window**: ≥ 2.5 s between the Imminent phase starting and
   any damage volume spawning. Enough for mobile touch-input latency.
2. **Safe-side bias**: the collapse damage volume must leave at least one
   `mineWidth(z) * 0.4` corridor passable on the side opposite the seam's `x`
   offset from `mineCenter(z)`.
3. **Vein collapses are scripted, not random**: because `VEINS` are one-shot
   (`broken`), their collapse sequence is deterministic and always survivable
   if the player moves after the Fracture cue.
4. **Respawn grace**: after `SEAM_RESPAWN_SECONDS` (150 s) elapses and a seam
   resets, integrity around it must recover to at least Fracture threshold so
   the next mining pass gets a fresh telegraph cycle.

---

## 6. Mobile and Low-Tier Considerations

**PROPOSAL**:

- Crack decals: 64 × 64 px atlas, no transparency blending — pure alpha-test.
- Particle counts capped: Hairline 0, Fracture ≤ 8, Imminent ≤ 16.
- Audio: all cues ≤ 48 kHz 16-bit mono, streamed not pre-loaded.
- HUD fallback: if particles are disabled (Low preset), show a screen-edge
  directional indicator (chevron toward collapse origin) during Fracture and
  Imminent phases.
- Touch: collapse direction indicator doubles as a swipe-away hint.

---

## 7. Interplay with Seam and Vein Data

| Source symbol | Relevance to collapse telegraphing |
|---|---|
| `ORES[ore].tier` | Scales integrity cost per strike — higher tier = less destabilisation per hit |
| `ORES[ore].hits` | Total strikes before depletion; integrity drain is `1 / hits` per strike |
| `Seam.face` | Wall-facing seams collapse toward the tunnel; non-face seams collapse downward |
| `mineCenter(z)`, `mineWidth(z)` | Define passable corridor; collapse must not block full width (§ 5.2) |
| `SEAM_REACH` (3 m) | Integrity influence radius matches interaction reach |
| `SeamState.left` | Live hit counter; telegraph phase derived from `left / ORES[ore].hits` |
| `VEINS[].tier` | Determines which vein collapses are possible given player progression |
| `veinRefusal` | If non-null the wall cannot break, so no collapse telegraph is needed |
| `broken()` | After vein break, integrity around the vein drops to Fracture immediately |

---

## 8. Acceptance Checks

1. Each visual phase is distinguishable on a 720 p mobile screen at Low preset.
2. Each audio phase is audible and directionally informative on stereo speakers
   and on a single mono speaker.
3. No collapse deals damage sooner than 2.5 s after the Imminent cue begins.
4. A full-width tunnel blockage never occurs; `mineWidth * 0.4` corridor stays
   clear (verified per `mineWidth(z)` at every seam `z`).
5. After `SEAM_RESPAWN_SECONDS`, integrity resets enough to restart the
   telegraph cycle from Hairline on next depletion.
6. `veinRefusal` returning non-null suppresses all collapse cues for that vein.
7. Frame budget for telegraph visuals: ≤ 0.5 ms GPU on Low tier.

---

*All items marked PROPOSAL require terrain-lane review before implementation.*
