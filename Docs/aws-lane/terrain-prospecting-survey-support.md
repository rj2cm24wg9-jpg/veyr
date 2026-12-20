# PROPOSAL — Prospecting Survey Tools: Underground Vein Discovery

| Field       | Value                                      |
|-------------|--------------------------------------------|
| **Status**  | PROPOSAL — not yet implemented             |
| **Lane**    | Devin (aws-lane)                           |
| **Domain**  | Destructible terrain · Mining · Caves      |
| **Created** | 2026-12-20                                 |

---

## 1  Purpose

Players exploring the underground in our dark-medieval browser RPG need a
skill-based, atmospheric way to locate ore veins hidden inside destructible
terrain.  Blind digging is tedious; an omniscient ore-overlay removes mystery.

This document proposes a **prospecting survey** system that sits between those
extremes.  It gives players graduated sensory cues — dowsing vibrations,
sounding echoes, visual shimmer — while preserving uncertainty through false
positives and skill-gated accuracy.  The system should reward investment in
the Prospecting skill tree and create meaningful gear progression without
trivialising exploration.

---

## 2  Proposal Details

### 2.1  Core Loop

1. Player equips a **survey tool** and activates it on a terrain tile.
2. The server samples nearby vein data within a radius determined by tool tier.
3. A **cue bundle** (audio hint, particle hint, UI indicator) is returned.
4. The player interprets cues, decides where to dig, and breaks terrain.

### 2.2  Cue Types

| Cue Category | Sensory Channel | Description |
|--------------|----------------|-------------|
| **Dowsing pulse** | Controller vibration / screen shake | Intensity increases with proximity to a vein. Directional bias hints at bearing. |
| **Sounding echo** | Audio pitch + delay | A knock/ping whose return time and timbre vary by rock density and vein material. |
| **Shimmer glint** | Particle / sprite overlay | Faint sparkle on terrain surface; colour loosely maps to ore family (warm = iron/copper, cool = silver/mithril). |

### 2.3  False Positives

To prevent surveys from being deterministic:

- Each survey roll includes a **noise factor** (0.0–1.0) inversely scaled by
  Prospecting skill level.
- Noise can generate **phantom cues** — valid-looking signals with no backing
  vein.
- Certain terrain types (wet limestone, volcanic tuff) have innate noise bonuses,
  making them harder to read.
- A critical-fail roll can invert directional bias for that single survey.

> **Design intent:** even a max-tier prospector should encounter ≈ 10-15 %
> false-positive rate to keep exploration tense.

### 2.4  Progression Tiers

| Tier | Tool | Unlock Condition | Scan Radius | Noise Floor | Extra |
|------|------|-----------------|-------------|-------------|-------|
| 0 | Wooden Dowsing Rod | Default | 3 tiles | 0.60 | Dowsing pulse only |
| 1 | Iron Sounding Pick | Prospecting 10 | 5 tiles | 0.45 | Adds sounding echo |
| 2 | Runed Divining Staff | Prospecting 25 + quest | 8 tiles | 0.30 | Adds shimmer glint |
| 3 | Obsidian Resonator | Prospecting 40 + rare drop | 12 tiles | 0.15 | Cues show vein size estimate |
| 4 | Abyssal Seismograph | Prospecting 55 + boss craft | 16 tiles | 0.08 | Reveals vein depth layer |

### 2.5  Server-Side Behaviour

- Vein data is **never sent to the client** raw; only cue bundles are
  transmitted to prevent data-mining.
- Survey cooldown per tile: **30 s base**, reduced by tool tier (min 10 s).
- Surveying consumes a small amount of tool durability.

### 2.6  Integration with Destructible Terrain

- Breaking a tile that contains a vein exposes an **ore node** with its own HP.
- Survey cues update in real-time as terrain is destroyed (radius shrinks to
  remaining hidden tiles).
- Cave-ins caused by reckless digging can **destroy veins**, adding risk to
  brute-force strategies.

---

## 3  Acceptance Tests

| # | Test | Expected Outcome |
|---|------|-----------------|
| AT-1 | Player activates Tier 0 rod next to a known vein (distance ≤ 3). | Dowsing pulse cue fires; no echo or shimmer. |
| AT-2 | Player activates Tier 0 rod with no vein within radius. | Either no cue or a phantom cue consistent with noise floor 0.60. |
| AT-3 | Player activates Tier 2 staff near two veins of different ore families. | All three cue channels fire; shimmer colours differ per family. |
| AT-4 | Player with Prospecting 55 uses Tier 4 tool. | Cue bundle includes vein size estimate and depth layer. |
| AT-5 | Player surveys, then destroys intervening tiles, then surveys again. | Second survey returns updated cues reflecting reduced hidden area. |
| AT-6 | Tile with no vein returns phantom cue. | Phantom cue is indistinguishable in format from a real cue. |
| AT-7 | Client packet inspection during survey. | No raw vein coordinates or ore-type enums are present in payload. |
| AT-8 | Player surveys same tile within cooldown window. | Action is rejected with informative UI message. |
| AT-9 | Cave-in destroys a vein tile. | Subsequent surveys no longer return cues for that vein. |
| AT-10 | Tool durability reaches zero mid-survey. | Survey fails gracefully; tool enters broken state. |

---

## 4  Risks & Open Questions

| # | Item | Notes |
|---|------|-------|
| R-1 | **Performance** — scanning 16-tile radius on dense maps may be expensive. | Consider spatial indexing (quad-tree) for vein lookup. Benchmark at 200 concurrent surveys. |
| R-2 | **Balancing false-positive rate** — too high feels unfair; too low removes tension. | Needs playtesting passes; expose noise floor as a tunable server config. |
| R-3 | **Accessibility** — reliance on audio/vibration cues may exclude some players. | Ensure every cue has a redundant visual UI indicator (icon + text tooltip). |
| R-4 | **Anti-cheat** — determined clients could time or correlate cue bundles to triangulate veins. | Rate-limit surveys per player; add random jitter to cue delivery timing. |
| R-5 | **Progression pacing** — Tier 4 tool may obsolete lower tiers too quickly. | Gate behind multi-step boss craft with weekly lockout materials. |
| R-6 | **Cave-in interaction** — destroying a vein via cave-in before discovery may frustrate players. | Show a post-collapse "dust cloud" hint so the loss feels telegraphed, not silent. |
| R-7 | **Scope creep** — survey system could expand into full geology simulation. | Keep v1 strictly about vein proximity cues; defer soil-layer analysis to a later proposal. |

---

*This document is a proposal only. No code, assets, or infrastructure changes
have been implemented. It is intended to seed discussion and task breakdown for
the Devin implementation lane.*
