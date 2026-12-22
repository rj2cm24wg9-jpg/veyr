# Veyrmarch — Opening-Hour Pilot: Terrain Onboarding

**Status:** PROPOSAL
**Author:** Support lane (AWS)
**Primary implementer:** Devin
**Last updated:** 2026-12-20

---

## 1. Purpose

Define the first-60-minutes new-player experience through the terrain-first
queue. The pilot proves that a brand-new player can excavate a starter patch,
discover a cave, mine their first ore, craft a tool upgrade, and feel a
satisfying dark-medieval pacing loop — all on mobile and desktop — before any
combat or narrative systems are required.

## 2. Scope

### In scope

- **Starter patch excavation** — procedural 5×5 dirt/rock tile patch spawned at
  session start; player clears tiles to reveal the cave entrance within
  ~8–12 minutes of real time.
- **First cave generation** — single-chamber cave (≤20 tiles) placed beneath
  the starter patch; fog-of-war reveal on tile interaction; ambient lighting
  cues (torch flicker, damp walls).
- **First ore deposit** — one guaranteed iron-ore vein inside the cave;
  extraction takes 3–5 tap/click actions; yields 2–4 ore units.
- **First tool upgrade** — anvil station auto-placed at cave mouth; player
  combines ore + starting pick to forge an improved pick (visible stat bump).
- **Pacing checkpoints** — telemetry hooks at minutes 0, 5, 15, 30, 45, 60
  recording: tiles cleared, cave entered (y/n), ore collected, upgrade
  crafted, idle time, drop-off point.
- **Mobile controls** — tap-to-dig, long-press-to-inspect, swipe-to-pan;
  minimum touch-target 44×44 CSS px; tested at 375×667 and 390×844 viewports.
- **Desktop controls** — click-to-dig, right-click-to-inspect, WASD/arrow pan,
  scroll-to-zoom.

### Out of scope

- Combat, NPC dialogue, multiplayer sync.
- Biome variety beyond dirt/rock/iron.
- Inventory beyond pick + ore + upgraded pick.
- Persistent save (session is ephemeral for the pilot).
- Sound design (placeholder silent or stub).
- Core terrain engine internals — Devin owns that; we supply integration
  tests and config only.

## 3. Acceptance Checks

Each check must pass in a live browser (Chrome latest, Safari iOS latest)
before the pilot is considered complete.

| # | Check | Pass criteria |
|---|-------|---------------|
| 1 | Starter patch renders | 5×5 grid visible within 2 s of page load on 4G throttle. |
| 2 | Tile excavation | Tapping/clicking a dirt tile removes it in ≤150 ms; rock tile shows crack after first hit, breaks on third. |
| 3 | Cave entrance reveal | Clearing the marked tile triggers cave-open animation (≤300 ms) and camera auto-pan downward. |
| 4 | Cave fog-of-war | Only tiles adjacent to player-revealed tiles are visible; others render as black. |
| 5 | Ore vein interaction | Ore tile shows extraction progress (3–5 actions); yields 2–4 ore added to HUD counter. |
| 6 | Anvil upgrade flow | Player drags ore onto anvil; upgrade completes in ≤1 s; pick sprite and stat label update. |
| 7 | Pacing — cave by 12 min | 80 % of 10 internal test sessions reach cave entrance within 12 minutes. |
| 8 | Pacing — upgrade by 30 min | 80 % of 10 internal test sessions complete tool upgrade within 30 minutes. |
| 9 | Pacing — no idle > 45 s | Median longest idle gap across sessions is ≤45 s (excluding intentional AFK). |
| 10 | Mobile tap targets | No interactive element smaller than 44×44 CSS px on 375-wide viewport. |
| 11 | Mobile gestures | Swipe-to-pan, long-press-to-inspect both functional on iOS Safari and Chrome Android. |
| 12 | Desktop controls | WASD pan, click-dig, right-click-inspect, scroll-zoom all functional in Chrome. |
| 13 | No JS errors | Zero uncaught exceptions in console during a full 60-min run. |
| 14 | Telemetry fires | All six pacing-checkpoint events appear in console/stub endpoint. |

## 4. Risks

| Risk | Likelihood | Impact | Mitigation |
|------|-----------|--------|------------|
| Cave generation stalls on low-end mobile GPU | Medium | High | Cap cave at 20 tiles; pre-compute geometry at session start. |
| Pacing too fast — player finishes in 20 min | Medium | Medium | Add rock-hardness variance; tune extraction action count up. |
| Pacing too slow — player bored before cave | Medium | High | Reduce starter patch to 4×4; add visual "dig here" hint at minute 6. |
| Touch-target overlap on small screens | Low | Medium | Enforce 44 px minimum in CSS lint rule; manual QA pass on SE-size device. |
| Devin engine API changes break integration | Medium | High | Pin engine version for pilot; wrap calls behind adapter module. |

## 5. Terrain Config Defaults (pilot)

```text
STARTER_PATCH_SIZE    = 5
ROCK_HIT_TO_BREAK    = 3
CAVE_MAX_TILES        = 20
ORE_ACTIONS_REQUIRED  = 4
ORE_YIELD_MIN         = 2
ORE_YIELD_MAX         = 4
UPGRADE_COST_ORE      = 3
PACING_CHECKPOINTS_MS = [0, 300000, 900000, 1800000, 2700000, 3600000]
TOUCH_TARGET_MIN_PX   = 44
```

## 6. Handoff Notes for Devin Session

1. **Start here** — this doc is the single source of truth for pilot scope.
   Do not expand beyond the acceptance checks above without a follow-up
   proposal.
2. **Engine integration** — import the terrain queue module as-is. If an API
   change is needed, flag it in a `BLOCKED:` comment and move on to the next
   check.
3. **Config** — use the defaults in Section 5. They are tuning knobs; hard-code
   for now, extract to a config file in a later pass.
4. **Testing** — write one integration test per acceptance check (playwright or
   equivalent). Stub telemetry to console.log for the pilot.
5. **Mobile QA** — use Chrome DevTools device mode for initial pass; real-device
   confirmation is a separate QA task post-pilot.
6. **PR convention** — prefix branch `pilot/opening-hour-`, one PR per logical
   chunk (patch, cave, ore, upgrade, controls, telemetry).
7. **Questions** — post in the AWS support thread; do not block on answers
   longer than 30 minutes — make a reasonable assumption, document it with a
   `TODO:` comment, and continue.

---

*End of proposal.*
