# Veyrmarch — AAA Asset Replacement and Production Plan (V6)

**Status: authoritative asset plan from 29 November 2026. No purchase or commission is approved by this document.** Every paid item below is an *option for the owner's approval* (D24, D25). Part of the V6 graphics package (`Docs/graphics/`).

Relationship to V5: `Docs/art/ASSET_AND_GRAPHICS_PIPELINE.md` §2 (player brief), §3 (NPC variety), §6 (environment kits) and §7.1 (asset table with routes D/P/C) stay valid **as specifications** where they do not conflict. V6 changes the target from "painted-real" to "grounded-realistic" (D22) and therefore changes sources, texture sets and the KayKit skeleton strategy (§3.3).

---

## 1. Principles

1. **Assets are the critical path.** The renderer can only show what it is given (`GRAPHICS_RENDERING_ARCHITECTURE_AUDIT.md` §1).
2. **Few sources, one look.** At most **three** primary sources: (1) CC0 scan libraries for materials, rocks and plants; (2) **one** commissioned character artist (or studio) for the character base and bosses; (3) **one** modular environment kit route (authored in-house on CC0 materials, or one commissioned kit). **No mixing of unrelated packs.** Every asset passes the look test (§7) before import.
3. **Licences are checked, recorded and never assumed.** Every file has a row in `Docs/art/ASSET_REGISTER.csv` with source URL, licence, date, and whether raw files are shipped to the browser.
4. **Web delivery is redistribution-adjacent.** A browser game serves its GLB and texture files to every visitor, who can save them. Licences that forbid "standalone" redistribution (Fab Standard, Mixamo) must be checked for web delivery specifically (§5.3). Prefer CC0 and owned commissions for anything shipped.
5. **Engine-portable sources.** Blender `.blend` + exported glTF + texture sources at 2–4k are kept in the repository's asset store (LFS or external bucket), so the work survives any engine decision.

---

## 2. What to keep, rework, retexture, re-rig, replace or create

| Item | Decision | Why |
| --- | --- | --- |
| Key art, zone art, UI art | **Keep** (re-shoot from engine after Phase D) — **but resolve provenance first**: `ASSET_REGISTER.csv` lists `keyart.webp`, `keyart-sm.webp` and the nine `zone-*.webp` as "provenance: ask owner" (added in `3cc6221` with no source). If they are AI-generated or from an unknown source, the owner must confirm the rights before they stay on the title screen (D26) | The strongest images in the game |
| Zone layouts, gameplay positions, colliders, quest anchors | **Keep** | Gameplay; graphics replace what sits on them |
| Procedural tree/rock/grass *placement* code | **Rework** to place authored assets | Placement and batching are good; the meshes are not |
| `ChunkBatch` / instancing | **Keep and extend** (LOD + impostor slots) | Proven performance path |
| Canvas textures (`engine/textures.ts`) | **Replace**; keep only as Low-tier fallbacks and for UI-ish effects (glow, dot, shaft) | No PBR data |
| Procedural buildings (`cottage()` etc.) | **Replace** with kit assemblies; the code becomes a kit *assembler* that reads layout data | Boxes cannot be bevelled into realism |
| KayKit Adventurers (player, NPCs, soldiers) | **Replace** | Chibi proportions cannot be fixed by retexturing |
| KayKit Skeletons (undead) | **Replace** | Same |
| KayKit animation clips | **Replace for realistic bodies**; keep as greybox only | Arcs authored for big heads and short limbs look wrong on realistic proportions |
| Quaternius animals | **Replace** (wolf/hound first) | Untextured, low fidelity |
| Particles, sky, water shaders | **Rework** | Structure fine, look to be rebuilt |
| Boss models (Cookie horse, Boe, Finlay, Grave King) | **Replace** with commissioned or authored hero assets | Bosses are the screenshots |

---

## 3. Characters (summary — full briefs in `CHARACTER_AND_ANIMATION_TRANSFORMATION.md`)

### 3.1 Route options for the realistic human base (D25)

| Route | What | Pros | Cons | Indicative cost (estimate, needs quotes) |
| --- | --- | --- | --- | --- |
| **C1 Commission a game-res base** (recommended) | One artist/studio sculpts, retopologises and textures a male and a female base at 14–16k tris LOD0, 3 LODs, 2048 atlas (albedo/normal/ORM), rigged to our skeleton, plus 8 heads | Owned outright; designed for web budgets; one consistent hand | Lead time 6–10 weeks; needs art direction and review | £4,000–£9,000 for two bodies + 8 heads |
| C2 MetaHuman-derived | Generate in MetaHuman, export, then decimate/retopologise, rebake, simplify the rig | Very realistic faces fast; MetaHuman licence now allows use in other engines (researched; terms in §5.2) | Built for UE: ≈ 600+ joint rigs, multi-layer skin/hair shaders, 4k+ maps; heavy tech-art to bring to 15k tris and a 60-joint rig; the "MetaHuman look" is recognisable; EULA must be re-read for web delivery | £0 licence below the revenue threshold + £3,000–£8,000 of tech-art time (estimate) |
| C3 Buy a realistic medieval character pack | One pack from one vendor for bases and costumes | Fast | Rarely web-budgeted; licence for web delivery must be checked; mixing risk | £100–£600 per pack (typical marketplace range, estimate) + adaptation |
| C4 In-house (Blender, owner/Devin + CC0 scans) | Build from open bases (e.g. MakeHuman CC0 exports) | Cheapest | Quality ceiling is the main risk for the single most important asset | £0 + significant time |

**Recommendation:** **C1** for the base and heads; C4 only for crowd costume variants on top of the C1 base; C2 as a fallback if C1 quotes are out of budget, after a one-week tech-art spike.

### 3.2 Creatures and bosses

| Asset | Route | Indicative cost (estimate) |
| --- | --- | --- |
| Wolf / hound family (rig + 3 variants) | Commission (same artist as C1 or a creature specialist) or one realistic CC0/owned base + retexture | £1,200–£3,000 |
| Deer, stag, horse | Lower priority; one realistic pack *if* licence allows web delivery, else commission | £0–£1,500 |
| Undead family (skeleton soldier, ghoul, revenant knight) | Commission on the C1 skeleton | £2,500–£5,000 |
| **Cookie** (giant antique rocking horse) | Commission or in-house hard-surface (carved wood + paint wear is very achievable in Blender with CC0 wood) | £600–£1,800 |
| **Boe** (giant cocker spaniel) | Commission (fur cards are specialist work) | £1,500–£3,500 |
| **Finlay** | Commission on the C1 base, unique head + black plate | £1,500–£3,000 |
| **Grave King** | Commission, hero priority, concept first | £3,500–£7,000 incl. concept |

### 3.3 Skeleton strategy (changes V5 §2)

V5 asked the new player to keep KayKit joint names so old clips retarget. **V6: keep the KayKit joint *names* as aliases for code compatibility, but do not reuse KayKit clips on realistic bodies** except as greybox. The realistic rig is a standard humanoid (≈ 55–65 joints: spine ×3, neck, head, jaw, clavicles, twist bones on forearms/upper arms/thighs, 2-bone fingers merged to 3 chains on Low, cloak ×3, slots). The animation set comes from §4.

---

## 4. Animation sources

| Route | What | Licence notes | Indicative cost |
| --- | --- | --- | --- |
| **A1 Commercial mocap library for locomotion and sword combat** (recommended) | One library with medieval sword-and-board, two-hand, unarmed, locomotion with starts/stops/turns | Licence must allow shipping in a web game; check "no standalone redistribution" against browser delivery | £150–£600 per library (estimate) |
| A2 Mixamo | Free, large catalogue | Free for commercial games, but redistribution of raw character/animation files is not allowed [Adobe Mixamo FAQ]; a web build serves the files — **legal check required before shipping**; fine for prototyping and as greybox | £0 |
| A3 Own capture (markerless video mocap service + cleanup) | Signature moves for bosses and the player's finishers | Owned | £20–£100/month service + cleanup time (estimate) |
| A4 Hand-keyed by a commissioned animator | Bosses, creatures | Owned | £150–£400 per finished clip (estimate) |

---

## 5. Environment sources and licences (researched)

### 5.1 CC0 libraries — primary source for materials, HDRIs, rocks and plants

| Source | Licence (researched 29 Nov 2026) | Use |
| --- | --- | --- |
| **Poly Haven** | All assets CC0, usable for any purpose including commercial; you may not claim authorship or re-license [polyhaven.com/license, docs FAQ] | HDRIs for IBL, ground/stone/wood textures, some rocks, trees, props |
| **ambientCG** | CC0 1.0; commercial use allowed, including redistributing as files [ambientcg.com, docs.ambientcg.com/license] | Bulk of the material library (2,000+ PBR materials) |
| KayKit / Quaternius | CC0 (already in the register) | Greybox only from now on |

### 5.2 Licensed libraries — options requiring owner approval

| Source | Licence (researched) | Fit | Risk |
| --- | --- | --- | --- |
| **Fab (incl. Megascans)** | Fab Standard License: use commercially, modify, and commercially distribute *Projects* with the assets incorporated; you may not distribute content on a standalone basis [fab.com/cla; Epic forum answers]. Megascans was free in full until end-2024; a selection remains free; the rest is paid. The Standard licence has personal and professional tiers — **which tier applies must be checked before any purchase** | Best-in-class scanned rocks, ground, plants | **Web delivery:** the browser downloads optimised derivatives (merged, decimated, KTX2) — arguably "incorporated", but not compiled like a native build. **Get written confirmation from Fab support for a browser game before using any Fab asset in production.** Until then, prototype only |
| **MetaHuman** | From mid-2025, MetaHuman characters may be used in other engines and tools; free below a revenue threshold, a UE seat above it (researched earlier this session; re-read the current EULA before use) | Route C2 above | Heavy tech-art; recognisable look; web-delivery clause to confirm |
| Mixamo | See §4 | Greybox | Raw-file redistribution not allowed |

### 5.3 The web-delivery licence rule

Every licence row in the register gets a new column, **`web_delivery_ok`**: `yes` (CC0, owned commission with full rights), `confirmed` (written confirmation from the licensor attached), or `no/unknown` (prototype only, blocked from production by CI — GX-A05).

---

## 6. Budget tiers for approval (D24)

All figures are **estimates for planning**, not quotes. Nothing is bought until the owner approves a tier and a specific quote.

| Tier | Spend | What it buys | Expected result |
| --- | --- | --- | --- |
| **T0 — £0** | CC0 + in-house Blender + Mixamo greybox | PBR materials, IBL, terrain, kit built in-house, MakeHuman-based characters | Removes the Roblox read in the *world*; characters stay the weak point. Honest ceiling: "good indie" world with mediocre people |
| **T1 — ≈ £6,000–£15,000** (recommended minimum) | T0 + C1 base (2 bodies, 8 heads) + one mocap library + Grave King + Finlay | The player, named NPCs and the two human bosses become realistic | The game stops looking like Roblox on every screen |
| T2 — ≈ £25,000–£45,000 | T1 + all creatures and bosses + one commissioned environment kit (village + fortification) + an animator for boss sets | Full cast and hero environments | A coherent grounded-realistic RPG on desktop High |
| T3 — £80,000+ | A small outsourced team over 9–12 months | Region-by-region bespoke art | Approaches the top of what a browser game can show; still not RDR2 |

**Recommendation:** approve **T0 now** (no money) so Phases A–C start immediately, and **T1 after the Phase B vertical slice** passes the VQ gate, so money is spent only once the pipeline has proved it can carry realistic assets.

---

## 7. Asset acceptance (applies to every import)

| Check | Rule | Enforced by |
| --- | --- | --- |
| Look | Matches `GRAPHICS_ART_DIRECTION_V6.md` §2 (proportion, wear, palette); side-by-side with the region's approved reference board | Human, VQ gate |
| Triangles | Per class: hero character 14–16k LOD0; NPC 8–12k; creature 6–12k; boss 20–35k; kit piece 300–1,500; hero prop 1–3k; rock 1–5k; tree 4–10k + impostor | `web/scripts/check-assets.mjs` (exists; extended in GX-A05) |
| LODs | 3 LODs + impostor for anything placed > 40 m away | GX-A05 |
| Textures | Albedo / normal / ORM; 2k source → KTX2 (UASTC for normals, ETC1S for colour) at 2k/1k/512 per tier | GX-B02 |
| Scale and pivot | Metres, +Y up, pivot at base, applied transforms | GX-A05 |
| Licence | Register row complete, `web_delivery_ok` = yes/confirmed | GX-A05 CI |
| Naming | `region_family_name_variant` | GX-A05 |

---

## 8. Production schedule (indicative)

| Weeks | Art | Engineering |
| --- | --- | --- |
| 1–4 | Reference boards per region; material library v1 from CC0; greybox kit | Phase A (measurement, leak, gates) + Phase B start |
| 5–10 | Village kit v1, rocks, trees for Hearthfen; character commission (if T1) starts with concept | PBR factory, KTX2, IBL, terrain splat, grade, CSM |
| 10–14 | **Hearthfen vertical slice** | VQ gate #1 — go/no-go for T1 spend |
| 14–30 | Kits for Harrenvale, Blackwood, Mire, Waste, Citadel; characters and creatures land | Phase C/D integration, LOD/impostors, streaming |
| 30–40 | Bosses and arenas; cinematics | Phase E, Ultra tier, polish |

The schedule assumes Devin full-time on the graphics lane plus one external artist for T1. **Estimate.**
