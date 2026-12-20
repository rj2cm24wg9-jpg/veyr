# W08 — Terrain Secrets Support

**Status:** PROPOSAL
**Author:** Support lane (AWS)
**Consumer:** Devin (primary engine implementer)
**Domain:** Veyrmarch — dark-medieval browser RPG, terrain-first queue

---

## 1. Purpose

Define how hidden caches, buried vaults, and secret passages exist within the
terrain layer system. Secrets are spatially embedded in excavation depth/layers
and revealed through discovery cues rather than brute-force digging. This
document gives Devin the data shapes, rules, and edge-case guidance needed to
wire secrets into the existing terrain queue without designing core engine
internals.

---

## 2. Scope

### In Scope

- Secret object schema and layer-binding rules.
- Discovery cue taxonomy (visual, auditory, environmental).
- Anti-grind mechanics that prevent exhaustive excavation.
- Protected quest-location guarantees.
- Acceptance checks Devin can run locally.

### Out of Scope

- Core terrain queue engine architecture (Devin owns this).
- Rendering / shader implementation of cues.
- Loot-table contents (handled by game-design lane).
- Multiplayer contention for shared secret sites.

---

## 3. Secret Object Schema

Each secret is a terrain-embedded record:

| Field              | Type       | Notes                                        |
|--------------------|------------|----------------------------------------------|
| `secret_id`        | uuid       | Unique across the world seed.                |
| `kind`             | enum       | `cache`, `vault`, `passage`                  |
| `layer_min`        | uint       | Shallowest layer where the secret exists.    |
| `layer_max`        | uint       | Deepest layer (inclusive). Same as min for thin secrets. |
| `discovery_cue`    | enum[]     | One or more cue types attached.              |
| `quest_protected`  | bool       | If true, cannot be revealed by free-dig.     |
| `cooldown_token`   | string?    | Null until claimed; prevents re-excavation.  |

### Kind Details

- **Cache** — single-layer, small footprint (1–2 tiles). Common.
- **Vault** — multi-layer, larger footprint (3×3+). Rare. Requires structural
  integrity check on surrounding tiles before exposure.
- **Passage** — vertical or lateral tunnel connecting two layers. Always spans
  ≥ 2 layers. Entry tile must be discovered before traversal.

---

## 4. Discovery Cues

Secrets are never invisible; at least one cue fires when a player excavates
within a **cue radius** (default: 2 tiles, configurable per secret).

| Cue Type        | Trigger Condition                        |
|-----------------|------------------------------------------|
| `visual`        | Discoloured soil / unusual stone texture. |
| `auditory`      | Hollow echo on dig action.               |
| `environmental` | Temperature shift, draft, moisture.      |
| `structural`    | Cracks or seams in adjacent walls.       |

Rule: every secret must carry at least one cue. Vaults must carry ≥ 2.

---

## 5. Anti-Grind Mechanics

To prevent players from strip-mining every tile:

1. **Dig Fatigue** — successive digs in the same chunk without rest increase
   stamina cost exponentially: `cost = base * 2^(n-1)` where `n` is the
   consecutive dig count (resets after 60 s idle or chunk change).
2. **Cue Gating** — a secret's bounding tiles cannot be excavated past
   `layer_min - 1` unless at least one of its cues has been perceived by the
   player. Dig attempts return "the earth resists."
3. **Diminishing Signals** — if a player ignores a cue and keeps digging
   elsewhere in the chunk, cue intensity fades after 5 actions, requiring
   re-approach.

---

## 6. Protected Quest Locations

Secrets flagged `quest_protected = true`:

- Are excluded from free-dig revelation entirely.
- Cues only activate when the player holds the corresponding quest state
  (checked via `player.quest_flags`).
- If a non-quest player excavates into the bounding box, layers render as
  normal inert terrain — no cue, no loot, no passage.
- Quest flag name convention: `q:<quest_id>:secret_unlock`.

---

## 7. Acceptance Checks

Devin should be able to verify the following in a local test harness:

1. **Schema valid** — a secret with missing `discovery_cue` fails validation.
2. **Cue fires** — excavating within cue radius of a cache produces ≥ 1 cue
   event in the action log.
3. **Cue gating blocks** — attempting to dig a secret's tile without prior cue
   perception returns a rejection.
4. **Fatigue curve** — 5 consecutive digs in one chunk produce costs
   `[base, 2×, 4×, 8×, 16×]`.
5. **Quest protection** — a secret with `quest_protected = true` is inert for
   a player lacking the quest flag; same secret is cued for a player with it.
6. **Vault integrity** — exposing a vault tile while surrounding support tiles
   are unexcavated succeeds; exposing it after removing supports triggers a
   collapse event.
7. **Passage connectivity** — a revealed passage correctly links its two layer
   endpoints for traversal.

---

## 8. Risks

| Risk                                  | Likelihood | Mitigation                              |
|---------------------------------------|------------|-----------------------------------------|
| Cue radius overlaps two secrets       | Medium     | Merge cue events; annotate source IDs.  |
| Fatigue feels punishing to casual players | Medium  | Tune base cost + reset timer via config.|
| Quest-flag check adds latency         | Low        | Cache quest flags on chunk load.        |
| Vault collapse cascades destroy nearby secrets | Low | Collapse radius capped at vault footprint +1. |

---

## 9. Handoff Notes for Devin

- Secret records should live in the existing chunk metadata; no new top-level
  store needed.
- Cue events are terrain-queue actions — emit them the same way dig results
  are emitted so the client can subscribe uniformly.
- Anti-grind values (fatigue base, reset timer, cue fade count) should be
  chunk-config constants, not hard-coded.
- `quest_protected` secrets can share the same spatial index as normal secrets;
  filtering happens at cue-emission time, not at index time.
- If anything in this doc conflicts with core engine constraints, engine wins —
  flag it and we'll revise here.
