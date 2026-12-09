# Devin — AAA Graphics Overhaul Mandate (V6)

**To:** Devin. **From:** the owner (via Claude's audit, 29 November 2026). **Scope:** the graphics lane only. Gameplay, multiplayer and saves continue under `Docs/programme/DEVIN_TRANSFORMATION_MANDATE.md` (V5), which still applies to everything this mandate does not cover.

## 1. Why this mandate exists

The owner is unhappy with how the game looks: it reads as a Roblox-style game. The audit (`AAA_GRAPHICS_CURRENT_STATE_AUDIT.md`) found that the cause is mainly **assets** — chibi characters from two systems (KayKit GLBs and the code-built rigs in `engine/rig.ts`), box-built buildings, canvas-painted textures, vertex-coloured terrain — and secondly **rendering and art direction** (Lambert lighting, no IBL, a lifted-shadow grade, a high centred camera). No graphics work has shipped since V5; that was the V5 plan, and it is now being re-prioritised.

## 2. What you are asked to do

1. Execute `GRAPHICS_TRANSFORMATION_BACKLOG.md` in phase order **A → B → C → D → E → F**, respecting each card's dependencies and owner decisions.
2. Treat the following as authoritative, in this order when they conflict:
   1. `GRAPHICS_PERFORMANCE_AND_QUALITY_TIERS.md` (budgets — V5 budgets unchanged — and the VQ gate);
   2. `GRAPHICS_ART_DIRECTION_V6.md` (target look; subject to D22);
   3. `GRAPHICS_RENDERING_ARCHITECTURE_AUDIT.md` (renderer decisions; D23);
   4. `ENVIRONMENT_AND_WORLD_VISUAL_TRANSFORMATION.md`, `CHARACTER_AND_ANIMATION_TRANSFORMATION.md`, `AAA_ASSET_REPLACEMENT_AND_PRODUCTION_PLAN.md`;
   5. V5 documents (`Docs/art/ASSET_AND_GRAPHICS_PIPELINE.md`, `Docs/art/ART_DIRECTION_BIBLE.md` for content and canon).
3. Do **not** start V5 cards that a GX card supersedes (listed in each card's last field).

## 3. Hard rules

| Rule | Detail |
| --- | --- |
| No purchases | Never buy, licence or commission anything. Prepare options and quotes; the owner decides (D24, D25, D27) |
| Licences | Every asset needs a register row with `web_delivery_ok` = yes/confirmed before it is merged (GX-A05). CC0 is the default. Fab/Megascans, MetaHuman, Mixamo and any marketplace pack are **prototype-only** until written confirmation for browser delivery is attached |
| No pack soup | Do not mix unrelated asset packs. One character source, one environment kit route, CC0 scan libraries for materials and nature |
| Budgets | V5 per-pass budgets are not weakened. A PR that exceeds a budget is not merged; raising a budget needs an owner decision backed by real-device data |
| Evidence | Never cite SwiftShader/headless numbers as performance. Headless is allowed for Low counts and layout screenshots, labelled `HEADLESS` |
| Visual gate | Every graphics PR includes before/after captures of the affected VQ scenes (at minimum) from a real GPU and a named phone, and waits for the owner's approval |
| Gameplay | Graphics work must not change combat timings, hitboxes, quest logic, save formats or multiplayer messages. Animation clips are retimed to the combat data, not the other way round |
| Flags | Every visible change ships behind a flag (`gfx.*`, `cam.v6`) for one release with the old path selectable |
| Production | Do not change Vercel settings, environment variables or Supabase. Normal PR → `main` flow only (D3 is effectively done: production builds from `main`) |
| Honesty | Do not write "AAA", "RDR2-like" or "done" in PRs. Describe what changed and attach the captures; the owner judges |

## 4. First two weeks (concrete)

1. GX-A02 — merge `feature/BENCH-01-per-pass` after review.
2. GX-A01 — `vq-scenes.json` + `vq.mjs`; baseline captures on a desktop GPU at High and a phone at Low/Medium.
3. GX-A03 — zone-disposal soak and fix.
4. GX-A05 — asset gate in CI; add `web_delivery_ok` to the register.
5. GX-A04 — device baseline with whatever devices exist; file it.
6. Start GX-A06 (Low budget recovery).
7. Prepare (do not send) a one-page commission brief for the character base (GX-D01) and the Grave King concept (GX-E01) from the briefs, for the owner to send to artists if D24/D25 are approved.

## 5. Reporting

- One PR per card; PR template sections: *What changed · VQ captures (before/after) · Counts (Low headless; Medium+ per-pass) · Device frame times · Licences added · Flags · Rollback*.
- Update `DEVELOPMENT_LOG.md` per merged card.
- Weekly: a short status in `Docs/graphics/STATUS.md` (new) with the phase, cards done, blocked decisions, and the latest contact sheet.

## 6. Stop and ask the owner when

- A card needs money, a licence or an artist.
- A budget cannot be met without lowering it.
- The VQ reviewer marks a scene *worse* and you believe the change is right anyway.
- The WebGPU spike (GX-B07) suggests a renderer migration.
- Any change would touch saves, multiplayer or production configuration.
