# Excavation Audio & Feedback Support

Support document for the primary terrain lane.
Grounded in `web/src/game/data/mining.ts`.

---

## 1  Material Palette

Every ore defined in `ORES` carries a `tier`, `hits`, and `color`.
Audio and feedback should key off these existing properties — no new data fields required.

| Material group | Source key(s) in `ORES` | Tier | Hits | Colour hint |
|---|---|---|---|---|
| Stone | `stone` | 2 | 3 | `0xc6bdb1` |
| Copper | `copper` | 2 | 4 | `0x56c79a` |
| Tin | `tin` | 2 | 4 | `0xc9cfd4` |
| Coal | `coal` | 3 | 4 | `0x818498` |
| Amethyst | `amethyst` | 3 | 5 | `0xa066d6` |
| Iron | `iron` | 4 | 5 | `0xd99c72` |
| Silver | `silver` | 4 | 5 | `0xeef2f6` |
| Gold | `gold` | 4 | 6 | `0xf0c94a` |
| Black Iron | `blackiron` | 6 | 6 | `0x8ca6f3` |
| Sapphire | `sapphire` | 6 | 7 | `0x3f6fd8` |
| Ruby | `ruby` | 6 | 7 | `0xd63a4a` |
| Grave Iron | `graveiron` | 7 | 7 | `0xce9af4` |

### PROPOSAL — Per-material dig sound mapping

Map each `Ore` key to one of three base sound classes derived from tier:

* **Soft** (tier 2): dull thud, loose rubble rattle.
* **Medium** (tier 3–4): metallic ring, moderate reverb.
* **Hard** (tier 6–7): sharp crystalline ping, heavy reverb.

Gem ores (`amethyst`, `sapphire`, `ruby`) override with a glassy chime variant
regardless of tier, identifiable by `item` prefix `gem_`.

---

## 2  Crack / Progress Feedback

`ORES[ore].hits` defines the total strikes to deplete a seam.
`seamDamage(ore, pickTier)` returns 0 (bounce), 1, or 2 damage per swing.

### PROPOSAL — Visual crack stages

Divide each seam's `hits` into three visual stages (fresh → cracked → shattered):

* **Stage 0** — 100 %–66 % HP remaining: surface scratches only.
* **Stage 1** — 65 %–33 % HP: visible fracture lines tinted toward `ORES[ore].color`.
* **Stage 2** — 32 %–1 % HP: deep cracks with particle dust in ore colour.

### PROPOSAL — Audio pitch progression

Each successive hit raises pitch by a fixed semitone offset (e.g. +1 st per hit)
so the player hears an ascending scale that implies progress without a HUD bar.

### PROPOSAL — Bounce feedback (damage = 0)

When `seamDamage` returns 0 the pick is too weak.
Play a flat clank with no pitch shift and trigger a brief screen-shake or
controller rumble pulse. Pair with the refusal text already returned by
`veinRefusal(v, pickTier)`.

---

## 3  Break Payoff

`seamDrops(ore, pickTier)` returns the loot array on depletion.
`VEINS` entries carry `loot` and `text` for one-time rockfall walls.

### PROPOSAL — Break moment

* Seam depletion: satisfying shatter sound scaled to tier; burst particle
  cloud coloured with `ORES[ore].color`; items visually tumble out.
* Vein (one-time wall from `VEINS`): heavier rumble, dust cloud, then the
  narrative `text` string displayed as a toast. Sound should feel unique
  from repeatable seams to mark the discovery.

---

## 4  Cave Ambience Transitions

Seams exist in surface zones (`over`, `kingdom`, `hunt`, `mire`, `waste`)
and in the `mine` zone. `mineCenter(z)` and `mineWidth(z)` describe the
tunnel geometry; `mineTierAt(z, span)` returns the local ore tier.

### PROPOSAL — Ambience layers

* **Surface zones**: wind / outdoor bed; mining sounds mix on top.
* **Mine entrance** (`MINE_ENTRANCE` at x 111, z 60): crossfade over ~3 s
  to underground reverb, dripping water, distant echoes.
* **Depth-driven intensity**: use `mineTierAt(z)` to blend in a low
  rumble layer that grows with tier, signalling danger and value.
* **Width-driven reverb**: feed `mineWidth(z)` into a convolution reverb
  wet/dry mix — narrow passages sound tighter, wide chambers echo.

---

## 5  Accessibility Alternatives to Audio Cues

### PROPOSAL — Visual substitutes

| Audio cue | Visual alternative |
|---|---|
| Per-material dig sound | Particle colour already keyed to `ORES[ore].color`; add a material icon flash on each hit. |
| Pitch-ascending progress | Crack-stage overlay (§ 2) plus a small radial progress ring around the crosshair. |
| Bounce (pick too weak) | Red flash on pick sprite; existing `veinRefusal` text shown as subtitle. |
| Break payoff | Full-screen brief flash tinted to ore colour; loot toast with item icons. |
| Cave ambience shift | Vignette darkens on mine entry; edge fog colour shifts with `mineTierAt`. |

### PROPOSAL — Subtitle / caption track

All excavation sounds should emit a caption event (e.g. `[stone cracking]`,
`[pick bounces]`) routed to an on-screen subtitle area, toggleable in
accessibility settings.

### PROPOSAL — Haptic channel

Where controller or device haptics are available, mirror every audio cue
with a distinct vibration pattern: light tap for soft ore, sharp pulse for
hard ore, long rumble for break, double pulse for bounce.

---

## 6  Acceptance Checks

| # | Check | Grounded in |
|---|---|---|
| 1 | Every `Ore` key in `ORES` has an assigned dig-sound class. | `ORES` keys |
| 2 | Gem ores (`item` prefix `gem_`) play the glassy chime variant. | `ORES.amethyst`, `sapphire`, `ruby` |
| 3 | Hit feedback pitch increments exactly `hits` times before break. | `ORES[ore].hits` |
| 4 | Bounce sound + visual plays when `seamDamage` returns 0. | `seamDamage()` |
| 5 | Break particles use the ore's `color` value. | `ORES[ore].color` |
| 6 | Each `VEINS` entry triggers its `text` toast on first break. | `VEINS[].text` |
| 7 | Ambience crossfades within 3 s of crossing `MINE_ENTRANCE`. | `MINE_ENTRANCE` |
| 8 | `mineTierAt(z)` drives rumble layer intensity inside the mine. | `mineTierAt()` |
| 9 | `mineWidth(z)` modulates reverb wet/dry inside the mine. | `mineWidth()` |
| 10 | Every audio cue has a visual and/or haptic alternative enabled by accessibility toggle. | § 5 |
| 11 | Caption events fire for all excavation sounds when subtitles are on. | § 5 |
| 12 | `SEAM_RESPAWN_SECONDS` (150 s) — no audio/visual lingers after respawn timer resets seam. | `SEAM_RESPAWN_SECONDS` |
