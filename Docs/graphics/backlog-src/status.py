# Verified implementation status, kept apart from the task cards. A task not listed is "open".
#   done     every acceptance criterion on the card is met and checked
#   partial  work exists; `remaining` says what is still missing against the card
# Each entry: (state, where it lives, what was verified and how, what remains)
# Add an entry only with evidence that can be re-run or opened. build.py renders the ledger from this.
STATUS = {
    "GX-A01": (
        "partial",
        "web/scripts/vq/ (vq-scenes.json, vq.mjs, lib.mjs, pw-shim.mjs, vq.test.mjs); Docs/graphics/vq/README.md; "
        "baseline in Docs/graphics/vq/baseline/low-1280x720-headless/. The files live in web/scripts/vq/, not at the "
        "web/scripts/ paths the card names",
        "HEADLESS only (SwiftShader, no GPU): `node scripts/vq/vq.mjs capture --baseline` wrote 41/41 images for the 34 scenes "
        "plus 2 dusk/night extras at Low 1280x720, 0 failed, 0 not settled; contact sheet written; `node --test "
        "scripts/vq/vq.test.mjs` passes. VQ-char-1 and VQ-char-2 use the close camera at 2.4 m with the full frame; "
        "their clips remain the fallback for older builds. The clean baseline manifest is commit `60dcf9b`, "
        "`gameCommit=60dcf9b`, `dirty=false`. Compared with the previous baseline merged in PR #32, 38 same-size images "
        "have median difference 2.4/255; 34/38 are at or under 5. The three close-camera images changed dimensions. "
        "The only outlier over 10/255 is VQ-boss-cookie-intro at 43.34; VQ-char-3 is 1.63. Settle-until-lighting-stable holds the hour every frame",
        "Desktop High on a real GPU and Low/Medium on a named phone are not captured (no hardware): `--gpu` and `--cdp` "
        "exist but have never been run. No setWeather: the game has no weather system yet (card GX-E05), so every scene "
        "uses the zone's built-in weather; vq.mjs calls setWeather when it exists. Night measures 51% of "
        "noon brightness against a 35% rule: filed in Docs/graphics/vq/README.md, not fixed. Cookie intro frame, the Tanic close-up and scenes with live mobs are "
        "not repeatable. Baseline is under Docs/graphics/vq/, not Docs/graphics/evidence/<date>/",
    ),
    "GX-A02": ("partial",
               "web/src/game/engine/perfhud.ts (per-pass counter shared by the overlay and web/scripts/bench.mjs), "
               "web/scripts/bench/views.json, web/scripts/bench/validate.mjs; merged in PR #6 @ 18b04cc",
               "HEADLESS only: CI job `benchmark method validation and Low cold views 1-6` passes (validation scene on Low, Medium, High; "
               "two Low cold runs agree exactly on calls and triangles). The overlay lists calls and triangles by pass; "
               "`npm test` covers the percentile maths",
               "Everything BENCH-01 still lacks (see Docs/programme status for BENCH-01): Low traversal views 1-6 outside +-2% of the "
               "2026-11-29 baseline for hearthfen (bed position), keep and waste; warm/traversal/disposal runs at Medium and High and "
               "the other viewports; exact repeat at Medium and High; no real-device run or overlay screenshot"),
    "GX-A03": ("partial",
               "web/src/game/Game.ts (zone unload behind localStorage veyrmarch.ff.zoneUnload=1, solo only), "
               "web/src/game/engine/models.ts, refcount.ts (+ refcount.test.ts), web/src/game/world/collide.ts, "
               "web/scripts/zone-soak.mjs; merged in PR #42 @ 9db72cf",
               "HEADLESS Low 1280x720, `node scripts/zone-soak.mjs --laps 2 --unload --idle 130`: growth plateaus after one lap "
               "(not a leak); with unloading on, both idle stops hold 42 textures against cold 35 (limit 42); geometries 92 vs 80. "
               "Portal re-entry into an unloaded zone, dead-mob respawn timing across an unload and title resume (18 mobs, same keys, "
               "187 calls / 104,750 triangles before and after) checked. Low cold calls and triangles equal the stored baseline; seeded "
               "combat logs stay byte-identical",
               "Programs 34 at idle against a Low budget of 28 (cold 31; GX-A06). Visual equivalence not proven: thresholded pixel "
               "diffs only, no manual review. 20-minute phone soak not run. With the flag on, an untouched abandoned boss resets on "
               "zone reload and the save's grave_king.fight increments (owner accepted). Unloading is off by default"),
    "GX-A05": ("done",
               "web/scripts/check-assets.mjs, web/scripts/check-assets.test.mjs, web/scripts/fixtures/asset-gate/, "
               "Docs/art/ASSET_REGISTER.csv (class, web_delivery_ok, rights_evidence, placement), "
               "Docs/art/ASSET_GATE_EXCEPTIONS.json, Docs/art/ASSET_GATE.md; CI steps `npm run check:assets` and `npm test`",
               "`npm test` (scripts/check-assets.test.mjs): the gate exits 1 on fixtures/asset-gate/bad with one failure per broken rule "
               "(no register row, no licence, web_delivery_ok missing/unknown/unsupported, over triangle and texture limits, no LODs, "
               "non-KTX2 texture, name, pivot) and exits 0 on fixtures/asset-gate/good. `npm run check:assets` exits 0 on the repository: "
               "31 files, of which 29 pass only by a listed exception (15 with unknown rights waiting on D26; 14 greybox models without "
               "LODs, V6 names or KTX2). Limits of the check are listed in Docs/art/ASSET_GATE.md",
               ""),
    "GX-B02": ("partial",
               "web/src/game/engine/ktx2.ts, ktx2-manifest.ts, models.ts; web/vite.config.ts (Basis transcoder from three's own copy, "
               "written to dist/basis/, no CDN); web/scripts/build-textures.mjs, build-textures.test.mjs, measure-ktx2.mjs; "
               "web/public/textures/shared_atlas_*.ktx2 (10 files); flag `veyrmarch.ff.ktx2`, off by default; "
               "Docs/graphics/evidence/GX-B02-headless-low.json",
               "With the flag off nothing changes (measured: no KTX2 request, same textures). `npm test` (build-textures.test.mjs): "
               "manifest, files and models agree. `npm run check:assets` exits 0 with the 10 KTX2 files registered and no new exception. "
               "`node scripts/measure-ktx2.mjs`, HEADLESS (software-rendered Chromium), Low, 3 runs each, standing in the castle: textures on "
               "scene materials are 44.62 MB with the flag off (35 textures, five of them 1k RGBA8 model atlases) and 19.29 MB with it on "
               "(34 textures, four of them 512 px BC7 atlases, 1.33 MB); sizes are computed from the texture data, not read from a GPU. "
               "Title to play 47.6-48.5 s off, 53.2-55.1 s on (slower with the flag); these are not device times. The player's repainted "
               "atlas is present in both modes. With the transcoder blocked every model falls back to its embedded image and the totals "
               "equal flag off",
               "Only the five existing 1k KayKit colour atlases are converted (ETC1S): no 2k tier, no normal maps so no UASTC, no "
               "photographic CC0 set, no region packs or streaming. Tier is chosen at model load, not on a later quality change. "
               "Canvas-painted world textures are untouched. Not measured: Medium/High, the Hearthfen slice against the 96/160/512/1024 MB "
               "budget, any real device (P1, D1), ASTC/ETC2 phones. Material test board not built, visual gate not approved. "
               "A recoloured body (the player) decodes the embedded 1k image as well, so it saves nothing there. "
               "ETC1S at 512 px is lossy: the flag-on look has not been reviewed. build-textures.mjs needs ktx (KTX-Software 4.4) and ffmpeg "
               "installed by hand; CI does not rebuild the files"),
}
