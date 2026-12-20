# Terrain Accessibility Support — PROPOSAL

> **Status:** PROPOSAL — nothing described here is implemented.
> **Lane:** AWS / Destructible Terrain, Excavation & Mining
> **Game context:** Dark-medieval browser RPG with destructible terrain systems.

---

## 1. Colour-Blind Safe Material and Vein Cues

**PROPOSAL** — Material types and ore veins should never rely on colour alone
to communicate identity or rarity.

- Each material category (stone,ite ore, gem vein,ite,ite, etc.) should carry a
  unique **silhouette shape** rendered inside or beside the terrain tile
  (e.g. pickaxe icon for base stone, diamond outline for gem veins, hexagon for
  metal ore).
- A short **text label** (2–4 characters, e.g. "Fe", "Au", "Gem") should be
  available as an overlay toggled via an accessibility setting.
- Vein rarity tiers should be communicated with a **pattern fill** (solid,
  hatched, cross-hatched, dotted) in addition to any colour shift.
- A "Colour-Blind Preview" option in settings should simulate Protanopia,
  Deuteranopia and Tritanopia so designers can verify contrast during QA.

**PROPOSAL** — The palette used for terrain materials should maintain a minimum
WCAG AA contrast ratio (4.5 : 1) against the surrounding rock background in
every simulated mode.

---

## 2. Remappable Excavation and Mining Keys

**PROPOSAL** — All excavation and mining input bindings should be fully
remappable from the Settings ▸ Controls panel.

| Default Binding | Action                  |
|-----------------|-------------------------|
| `E`             | Begin / confirm excavation swing |
| `R`             | Cycle active tool       |
| `Tab`           | Open excavation radial menu |
| `1`–`5`         | Quick-select tool slot  |

- Conflicts with existing bindings should surface an inline warning before
  saving.
- Remapped bindings should persist per-account and sync across sessions.

---

## 3. Hold vs Toggle Mining Mode

**PROPOSAL** — Players should be able to choose between two mining activation
styles in Settings ▸ Accessibility ▸ Mining Input Mode:

- **Hold** (default) — the mining action continues while the key/button is held
  and stops on release.
- **Toggle** — a single press starts mining; a second press (or movement input)
  stops it.

This reduces sustained key-press requirements for players with motor
disabilities.

---

## 4. Reduced Camera Shake

**PROPOSAL** — Excavation impacts should trigger camera shake scaled by a
"Screen Shake Intensity" slider (0 %–100 %, default 80 %).

- At 0 % all excavation-related camera movement should be suppressed entirely.
- The setting should be independent of combat screen-shake settings so players
  can tune each context separately.

---

## 5. High-Contrast Protected-Anchor Markers

**PROPOSAL** — Protected structural anchors (terrain cells that cannot be
destroyed) should be visually distinct under a high-contrast mode:

- A solid, bright outline (minimum 3 px at reference 1080p resolution) should
  surround each protected cell.
- An inset icon (shield glyph) should appear when "Show Anchor Icons" is
  enabled.
- Outline colour should be chosen from a high-contrast pair (black + yellow)
  that remains distinguishable under all three simulated colour-blind modes.

---

## 6. Audio and Visual Feedback Pairs

**PROPOSAL** — Every excavation and mining event should provide **both** an
audio cue and a visual cue so that neither deaf/hard-of-hearing nor visually
impaired players lose critical information.

| Event                        | Audio Cue                    | Visual Cue                          |
|------------------------------|------------------------------|-------------------------------------|
| Swing connects with terrain  | Impact thud (pitch varies)   | Radial crack particle + flash ring  |
| Material yield collected     | Chime with rarity pitch      | Floating icon + label toast         |
| Tool durability warning      | Metallic stress creak        | Tool icon flashes red + progress bar |
| Protected anchor struck      | Dull clang + voice bark      | Shield icon pulse + screen-edge tint |
| Excavation complete          | Collapse rumble              | Dust cloud + "Complete" banner      |

- Audio cues should respect the master SFX volume and a dedicated
  "Excavation Audio" sub-channel.
- Visual cues should respect the Reduced Motion preference (see §4) by
  substituting static indicators when shake/particles are minimised.

---

## 7. Mobile Touch Target Sizes

**PROPOSAL** — On touch devices, all excavation and mining interactive elements
should meet a minimum touch target of **48 × 48 CSS pixels** (per WCAG 2.5.8
guidance).

- The excavation radial menu segments should have at least 48 px radial depth.
- Tool-swap buttons in the mobile HUD should be spaced with a minimum 8 px gap
  to prevent mis-taps.
- A "Large Touch Targets" toggle should scale interactive elements to 64 × 64
  CSS pixels for players who need additional clearance.

---

## 8. Settings Defaults

**PROPOSAL** — On first launch the following accessibility-related defaults
should apply to excavation and mining systems:

| Setting                        | Default Value |
|--------------------------------|---------------|
| Mining Input Mode              | Hold          |
| Screen Shake Intensity         | 80 %          |
| Show Material Labels           | Off           |
| Show Anchor Icons              | Off           |
| High-Contrast Anchor Outlines  | Off           |
| Colour-Blind Preview Mode      | None          |
| Large Touch Targets (mobile)   | Off           |
| Excavation Audio Sub-Channel   | 100 %         |

All settings should be discoverable under Settings ▸ Accessibility ▸ Terrain.

---

## 9. Acceptance Tests

**PROPOSAL** — The following acceptance criteria should be verified before the
terrain accessibility features are considered complete:

1. With all colour channels except luminance removed, every material type
   remains distinguishable by shape and pattern alone.
2. Remapping the excavation key to a non-default binding correctly triggers
   mining with no residual response on the old binding.
3. Toggle mining mode starts on first press and stops on second press without
   requiring the key to be held.
4. Setting Screen Shake Intensity to 0 % produces zero camera displacement
   during excavation.
5. Protected-anchor outlines pass a 4.5 : 1 contrast ratio check against
   adjacent terrain in high-contrast mode.
6. Muting all audio still provides complete excavation state information
   through visual cues alone.
7. Disabling all visual effects still provides complete excavation state
   information through audio cues alone.
8. On a touch device, no excavation interactive element measures below
   48 × 48 CSS pixels at default scale.
9. Enabling "Large Touch Targets" increases interactive elements to at least
   64 × 64 CSS pixels with 8 px minimum gap.
10. A fresh account loads with exactly the default settings listed in §8.
