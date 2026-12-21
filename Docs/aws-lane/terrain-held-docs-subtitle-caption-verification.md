# Subtitle & Caption Verification — Quest / Boss Dialogue and Audio Cues

> **Lane:** Terrain-support (held-docs)
> **Source of truth:** `web/src/game/data/bosses.ts` — `BossDef` type, `BOSSES` record
> **Audience:** Primary-lane transfer

---

## 1  Purpose

Verify that every boss encounter and its associated audio cues are captioned with
correct speaker labels, offer configurable size/background options, and that no
gaps exist between the data definitions and the subtitle assets.

---

## 2  Boss Roster (canonical order from `BOSSES`)

The table preserves insertion order of the `BOSSES` record in
`web/src/game/data/bosses.ts`.

| # | `id`         | `name`                                | `title` (subtitle text)                                      | `zone`     | `music`          |
|---|-------------|---------------------------------------|--------------------------------------------------------------|-----------|-----------------|
| 1 | `cookie`     | Evil Toy Penguin Caller Cookie        | "It bows. Then the toys stand up."                           | `castle`  | `boss_cookie`   |
| 2 | `boe`        | Boe, the Collared Hound               | "He wags. The collar glows."                                 | `kennel`  | `boss_boe`      |
| 3 | `bram`       | Bram, Warden of the Giant Forest      | "The trees lean in. He was a man once."                      | `over`    | `boss_boe`      |
| 4 | `finlay`     | Finlay, Captain of the March          | "He is already here. He is furious you are late."            | `keep`    | `boss_finlay`   |
| 5 | `stevie`     | Stevie, Lord of Burger Land           | "He was only flipping burgers. Then you walked in."          | `burger`  | `boss_boe`      |
| 6 | `grave_king` | The Grave King                        | "The court kneels. The femurs creak. He stands."             | `citadel` | `boss_grave`    |

---

## 3  Speaker-Label Requirements

Each caption line MUST carry a speaker label derived from `BossDef.name`.

- **Boss title cards** — label = `BossDef.name`, displayed when the `title`
  string appears on screen at fight start.
- **Audio-cue captions** (music stings, SFX) — label = `[Audio]` or the boss
  name when the cue is diegetic.

---

## 4  Size and Background Options

**PROPOSAL** — Expose two player-facing settings in the subtitle system:

| Setting            | Values                        | Default   |
|--------------------|-------------------------------|-----------|
| Caption text size  | Small / Medium / Large        | Medium    |
| Caption background | None / 50 % black / 80 % black | 50 % black |

These settings should apply uniformly to boss `title` captions and any
quest-dialogue subtitles rendered during encounters.

---

## 5  Gap Analysis

### 5.1  Music-track reuse

Bosses `boe`, `bram`, and `stevie` share `music: "boss_boe"`.
Only `cookie`, `finlay`, and `grave_king` have unique tracks.

- **GAP:** No distinct audio-cue caption set exists for `bram` or `stevie`
  when they reuse `boss_boe`. Confirm whether shared music requires
  per-boss caption variants or a single shared caption keyed to the track id.

### 5.2  Missing quest-dialogue references

`BossDef` contains `title` but no further dialogue lines.

- **GAP:** If pre-fight or post-fight dialogue exists outside `bosses.ts`,
  those strings are not referenced here. Primary lane should confirm the
  source file(s) so captions can be verified.

### 5.3  Reward announcements

`BossDef.rewards` lists item tuples (e.g. `["wpn_cookie_blade", 1]`).

- **GAP:** No caption or audio-cue specification exists for reward
  grant moments. **PROPOSAL** — Add a brief on-screen caption:
  `[Reward] <item display name> ×<count>` using the same size/background
  settings from §4.

---

## 6  Acceptance Checks

| #  | Check                                                                                   | Pass |
|----|-----------------------------------------------------------------------------------------|------|
| A1 | Every `id` in `BOSSES` has a matching subtitle entry with speaker label.                | ☐    |
| A2 | Speaker labels match `BossDef.name` exactly (case-sensitive).                           | ☐    |
| A3 | `title` strings render at fight start with correct label and background.                | ☐    |
| A4 | Each unique `music` value (`boss_cookie`, `boss_boe`, `boss_finlay`, `boss_grave`) has an `[Audio]` caption cue. | ☐ |
| A5 | Size and background settings (§4) apply to all caption types.                           | ☐    |
| A6 | Boss insertion order (`cookie → boe → bram → finlay → stevie → grave_king`) preserved in any UI list. | ☐ |
| A7 | Gaps in §5 resolved or explicitly deferred by primary lane.                             | ☐    |

---

## 7  Notes for Primary Lane

- This document invents no coordinates, ids, or APIs beyond those in
  `web/src/game/data/bosses.ts`.
- All items marked **PROPOSAL** require primary-lane approval before
  implementation.
- Once gap items (§5) are resolved, update this doc and re-run acceptance
  checks.
