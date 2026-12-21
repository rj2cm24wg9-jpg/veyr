# Weather-Accessibility Verification — Terrain / Mining Support

**Lane:** AWS (supporting) → transfer-ready for Primary (terrain engine)
**Scope:** Verify that no terrain or mining hazard signal relies solely on weather
visuals or audio; propose redundant cues and reduction options.
**Source file (read-only reference):** `web/src/game/data/mining.ts`

---

## 1  Purpose

Weather effects (rain, fog, snow, lightning) can obscure visual cues and mask
audio cues. Players with low-vision, colour-vision deficiency, or hearing loss
must still perceive every hazard the mining/terrain systems communicate. This
document audits the data surface exposed by `mining.ts` and flags any channel
that could become weather-dependent, then proposes redundant alternatives.

---

## 2  Audit of Hazard-Signalling Surfaces in `mining.ts`

### 2.1  Ore colour (`ORES[*].color`)

Each ore definition carries a single `color` hex value (e.g. `copper` →
`0x56c79a`, `iron` → `0xd99c72`). These colours are the only per-ore visual
differentiator stored in data. Under heavy fog, rain particle overlay, or
desaturated storm lighting, several pairs risk conflation:

| Pair | Hex values | Risk |
|---|---|---|
| `stone` / `tin` | `0xc6bdb1` / `0xc9cfd4` | Near-identical luminance; fog wash-out |
| `coal` / `blackiron` | `0x818498` / `0x8ca6f3` | Blue channel only; deuteranopia-safe but tritanopia-risk |
| `ruby` / `copper` | `0xd63a4a` / `0x56c79a` | Red-green; protanopia/deuteranopia risk under any lighting |

### 2.2  Seam tier gating (`seamDamage`, `veinRefusal`)

`seamDamage()` returns `0` when `pickTier < ORES[ore].tier`; `veinRefusal()`
returns a text string explaining the block. The refusal is **text-only** — no
audio or visual flash is defined in data. This is safe from weather masking but
has no redundant non-text channel.

### 2.3  Vein discovery text (`VEINS[*].text`, `VEINS[*].needs`)

Lore strings such as `"The rock is packed tight with ore. It wants …"` are
pure text. Weather cannot mask them, but they lack a non-text fallback for
screen-reader or braille-display users if the UI renders them as texture.

### 2.4  Seam respawn timer (`SEAM_RESPAWN_SECONDS`, `SeamState.resetAt`)

A 150-second cooldown. If the only indication of "seam depleted / ready" is a
colour or particle change on the rock face, weather could hide it.

### 2.5  Mine geometry helpers (`mineCenter`, `mineWidth`)

These produce the tunnel shape. No hazard signal lives here; geometry is
weather-independent. No action required.

---

## 3  PROPOSAL — Redundant Cue Additions

> All items below are **PROPOSAL**; they require primary-lane approval before
> any game-code change.

### P-1  Ore icon / shape silhouette per tier

Add a distinct **shape marker** (triangle, diamond, hexagon …) rendered on or
beside each seam, keyed to `ORES[ore].tier`. Shape is weather-proof and
colour-independent. Data addition: a `symbol` field on each ore entry.

### P-2  High-contrast outline mode for seams

When a "Reduce Weather FX" or "High Contrast" accessibility option is active,
seam meshes receive a solid 2 px screen-space outline whose colour is chosen
from a verified-accessible palette, bypassing the ore `color` value.

### P-3  Haptic / controller-rumble pulse on seam proximity

`SEAM_REACH` (value `3`) already defines an interaction radius. PROPOSAL: when
the player enters this radius, emit a short haptic pulse pattern unique to the
ore tier, giving a non-visual, non-audio cue.

### P-4  Screen-reader–friendly vein refusal

`veinRefusal()` already returns descriptive text. PROPOSAL: ensure the UI
layer exposes this string via an ARIA live region (or platform equivalent) so
assistive technology reads it immediately, not only on focus.

### P-5  Seam-state icon (depleted / ready)

Add a small UI icon (pickaxe intact vs. pickaxe broken) on the seam nameplate
to indicate `SeamState.left > 0` vs. depleted, independent of particle or
colour changes that weather may obscure.

### P-6  "Reduce Weather" option scope

PROPOSAL: a user-facing toggle that suppresses fog density, rain particle
alpha, and storm desaturation specifically within `SEAM_REACH` of any seam or
`VEINS[*]` position, preserving atmosphere elsewhere.

---

## 4  Acceptance Checks

| # | Check | Pass criteria |
|---|---|---|
| A-1 | No ore is distinguishable **only** by `color` under worst-case weather | At least one non-colour cue (P-1 or P-2) is present per seam |
| A-2 | `veinRefusal` text reachable by assistive tech | Screen-reader announces refusal within 1 s of interaction (P-4) |
| A-3 | Seam depletion state perceivable without particles | Icon (P-5) visible and correct for both `left > 0` and `left === 0` |
| A-4 | Tier-gated hazard perceivable without audio | Haptic cue (P-3) or visual symbol (P-1) fires on approach |
| A-5 | "Reduce Weather" toggle does not break gameplay | All `seamDamage`, `seamDrops`, `SEAM_RESPAWN_SECONDS` logic unchanged |
| A-6 | Colour-blind simulation pass (protanopia, deuteranopia, tritanopia) | Every ore pair in §2.1 table distinguishable with P-1 + P-2 active |
| A-7 | Full-fog + full-rain stress test | Player can locate, identify, and mine every ore type in `SEAMS` |

---

## 5  Transfer Notes for Primary Lane

- This document proposes **no game-code edits**; all items are PROPOSAL.
- Data symbols referenced: `ORES`, `Ore`, `SEAMS`, `Seam`, `SEAM_REACH`,
  `SEAM_RESPAWN_SECONDS`, `SeamState`, `seamDamage`, `seamDrops`, `VEINS`,
  `Vein`, `veinRefusal`, `mineCenter`, `mineWidth` — all from
  `web/src/game/data/mining.ts`.
- No coordinates, ids, or APIs have been invented; all values cited are
  verbatim from the source file.
- Primary lane owns implementation; this lane will verify acceptance checks
  post-merge on request.
