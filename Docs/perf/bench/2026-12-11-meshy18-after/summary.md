# Benchmark report 2026-12-11-meshy18-after

Evidence label: **HEADLESS**. HEADLESS figures come from headless Chromium on SwiftShader: counts and screenshots are valid; frame time, GPU memory and thermal behaviour are not measured here and no figure below is a device performance claim.

Commits: f95c843. Method: per-pass counting as in `Docs/perf/README.md` §3 (30 frames waited after arriving, then the median of frames 31–40). Raw files: `raw/`. Screenshots: `shots/<view>_<tier>_<viewport>.png`.

## Cold runs (a new browser context per view)

### Cold — low — 390x844

| # | View | Label | Main calls | Main tris | Shadow calls | Shadow tris | Post calls | Post tris | Programs | Textures | Geometries | Attributed calls | Attributed tris |
| --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- |
| 1 | `hearthfen_square` | not measured | not measured | not measured | not measured | not measured | not measured | not measured | not measured | not measured | not measured | not measured | not measured |
| 2 | `forest_edge` | not measured | not measured | not measured | not measured | not measured | not measured | not measured | not measured | not measured | not measured | not measured | not measured |
| 3 | `harrenvale` | not measured | not measured | not measured | not measured | not measured | not measured | not measured | not measured | not measured | not measured | not measured | not measured |
| 4 | `mire` | not measured | not measured | not measured | not measured | not measured | not measured | not measured | not measured | not measured | not measured | not measured | not measured |
| 5 | `keep` | not measured | not measured | not measured | not measured | not measured | not measured | not measured | not measured | not measured | not measured | not measured | not measured |
| 6 | `waste` | not measured | not measured | not measured | not measured | not measured | not measured | not measured | not measured | not measured | not measured | not measured | not measured |
| 7 | `kingsroad_open` | not measured | not measured | not measured | not measured | not measured | not measured | not measured | not measured | not measured | not measured | not measured | not measured |
| 8 | `nursery_arena` | not measured | not measured | not measured | not measured | not measured | not measured | not measured | not measured | not measured | not measured | not measured | not measured |
| 9 | `kennel_runs` | not measured | not measured | not measured | not measured | not measured | not measured | not measured | not measured | not measured | not measured | not measured | not measured |
| 10 | `citadel_throne` | not measured | not measured | not measured | not measured | not measured | not measured | not measured | not measured | not measured | not measured | not measured | not measured |
| 11 | `combat_stress` | not measured | not measured | not measured | not measured | not measured | not measured | not measured | not measured | not measured | not measured | not measured | not measured |
| 12 | `party_of_four` | not measured | not measured | not measured | not measured | not measured | not measured | not measured | not measured | not measured | not measured | not measured | not measured |

### Cold — low — 844x390

| # | View | Label | Main calls | Main tris | Shadow calls | Shadow tris | Post calls | Post tris | Programs | Textures | Geometries | Attributed calls | Attributed tris |
| --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- |
| 1 | `hearthfen_square` | not measured | not measured | not measured | not measured | not measured | not measured | not measured | not measured | not measured | not measured | not measured | not measured |
| 2 | `forest_edge` | not measured | not measured | not measured | not measured | not measured | not measured | not measured | not measured | not measured | not measured | not measured | not measured |
| 3 | `harrenvale` | not measured | not measured | not measured | not measured | not measured | not measured | not measured | not measured | not measured | not measured | not measured | not measured |
| 4 | `mire` | not measured | not measured | not measured | not measured | not measured | not measured | not measured | not measured | not measured | not measured | not measured | not measured |
| 5 | `keep` | not measured | not measured | not measured | not measured | not measured | not measured | not measured | not measured | not measured | not measured | not measured | not measured |
| 6 | `waste` | not measured | not measured | not measured | not measured | not measured | not measured | not measured | not measured | not measured | not measured | not measured | not measured |
| 7 | `kingsroad_open` | not measured | not measured | not measured | not measured | not measured | not measured | not measured | not measured | not measured | not measured | not measured | not measured |
| 8 | `nursery_arena` | not measured | not measured | not measured | not measured | not measured | not measured | not measured | not measured | not measured | not measured | not measured | not measured |
| 9 | `kennel_runs` | not measured | not measured | not measured | not measured | not measured | not measured | not measured | not measured | not measured | not measured | not measured | not measured |
| 10 | `citadel_throne` | not measured | not measured | not measured | not measured | not measured | not measured | not measured | not measured | not measured | not measured | not measured | not measured |
| 11 | `combat_stress` | not measured | not measured | not measured | not measured | not measured | not measured | not measured | not measured | not measured | not measured | not measured | not measured |
| 12 | `party_of_four` | not measured | not measured | not measured | not measured | not measured | not measured | not measured | not measured | not measured | not measured | not measured | not measured |

### Cold — low — 1280x720

| # | View | Label | Main calls | Main tris | Shadow calls | Shadow tris | Post calls | Post tris | Programs | Textures | Geometries | Attributed calls | Attributed tris |
| --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- |
| 1 | `hearthfen_square` | not measured | not measured | not measured | not measured | not measured | not measured | not measured | not measured | not measured | not measured | not measured | not measured |
| 2 | `forest_edge` | not measured | not measured | not measured | not measured | not measured | not measured | not measured | not measured | not measured | not measured | not measured | not measured |
| 3 | `harrenvale` | not measured | not measured | not measured | not measured | not measured | not measured | not measured | not measured | not measured | not measured | not measured | not measured |
| 4 | `mire` | not measured | not measured | not measured | not measured | not measured | not measured | not measured | not measured | not measured | not measured | not measured | not measured |
| 5 | `keep` | not measured | not measured | not measured | not measured | not measured | not measured | not measured | not measured | not measured | not measured | not measured | not measured |
| 6 | `waste` | not measured | not measured | not measured | not measured | not measured | not measured | not measured | not measured | not measured | not measured | not measured | not measured |
| 7 | `kingsroad_open` | not measured | not measured | not measured | not measured | not measured | not measured | not measured | not measured | not measured | not measured | not measured | not measured |
| 8 | `nursery_arena` | not measured | not measured | not measured | not measured | not measured | not measured | not measured | not measured | not measured | not measured | not measured | not measured |
| 9 | `kennel_runs` | not measured | not measured | not measured | not measured | not measured | not measured | not measured | not measured | not measured | not measured | not measured | not measured |
| 10 | `citadel_throne` | not measured | not measured | not measured | not measured | not measured | not measured | not measured | not measured | not measured | not measured | not measured | not measured |
| 11 | `combat_stress` | not measured | not measured | not measured | not measured | not measured | not measured | not measured | not measured | not measured | not measured | not measured | not measured |
| 12 | `party_of_four` | not measured | not measured | not measured | not measured | not measured | not measured | not measured | not measured | not measured | not measured | not measured | not measured |

### Cold — low — 1920x1080

| # | View | Label | Main calls | Main tris | Shadow calls | Shadow tris | Post calls | Post tris | Programs | Textures | Geometries | Attributed calls | Attributed tris |
| --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- |
| 1 | `hearthfen_square` | not measured | not measured | not measured | not measured | not measured | not measured | not measured | not measured | not measured | not measured | not measured | not measured |
| 2 | `forest_edge` | not measured | not measured | not measured | not measured | not measured | not measured | not measured | not measured | not measured | not measured | not measured | not measured |
| 3 | `harrenvale` | not measured | not measured | not measured | not measured | not measured | not measured | not measured | not measured | not measured | not measured | not measured | not measured |
| 4 | `mire` | not measured | not measured | not measured | not measured | not measured | not measured | not measured | not measured | not measured | not measured | not measured | not measured |
| 5 | `keep` | not measured | not measured | not measured | not measured | not measured | not measured | not measured | not measured | not measured | not measured | not measured | not measured |
| 6 | `waste` | not measured | not measured | not measured | not measured | not measured | not measured | not measured | not measured | not measured | not measured | not measured | not measured |
| 7 | `kingsroad_open` | not measured | not measured | not measured | not measured | not measured | not measured | not measured | not measured | not measured | not measured | not measured | not measured |
| 8 | `nursery_arena` | not measured | not measured | not measured | not measured | not measured | not measured | not measured | not measured | not measured | not measured | not measured | not measured |
| 9 | `kennel_runs` | not measured | not measured | not measured | not measured | not measured | not measured | not measured | not measured | not measured | not measured | not measured | not measured |
| 10 | `citadel_throne` | not measured | not measured | not measured | not measured | not measured | not measured | not measured | not measured | not measured | not measured | not measured | not measured |
| 11 | `combat_stress` | not measured | not measured | not measured | not measured | not measured | not measured | not measured | not measured | not measured | not measured | not measured | not measured |
| 12 | `party_of_four` | not measured | not measured | not measured | not measured | not measured | not measured | not measured | not measured | not measured | not measured | not measured | not measured |

### Cold — medium — 390x844

| # | View | Label | Main calls | Main tris | Shadow calls | Shadow tris | Post calls | Post tris | Programs | Textures | Geometries | Attributed calls | Attributed tris |
| --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- |
| 1 | `hearthfen_square` | not measured | not measured | not measured | not measured | not measured | not measured | not measured | not measured | not measured | not measured | not measured | not measured |
| 2 | `forest_edge` | not measured | not measured | not measured | not measured | not measured | not measured | not measured | not measured | not measured | not measured | not measured | not measured |
| 3 | `harrenvale` | not measured | not measured | not measured | not measured | not measured | not measured | not measured | not measured | not measured | not measured | not measured | not measured |
| 4 | `mire` | not measured | not measured | not measured | not measured | not measured | not measured | not measured | not measured | not measured | not measured | not measured | not measured |
| 5 | `keep` | not measured | not measured | not measured | not measured | not measured | not measured | not measured | not measured | not measured | not measured | not measured | not measured |
| 6 | `waste` | not measured | not measured | not measured | not measured | not measured | not measured | not measured | not measured | not measured | not measured | not measured | not measured |
| 7 | `kingsroad_open` | not measured | not measured | not measured | not measured | not measured | not measured | not measured | not measured | not measured | not measured | not measured | not measured |
| 8 | `nursery_arena` | not measured | not measured | not measured | not measured | not measured | not measured | not measured | not measured | not measured | not measured | not measured | not measured |
| 9 | `kennel_runs` | not measured | not measured | not measured | not measured | not measured | not measured | not measured | not measured | not measured | not measured | not measured | not measured |
| 10 | `citadel_throne` | not measured | not measured | not measured | not measured | not measured | not measured | not measured | not measured | not measured | not measured | not measured | not measured |
| 11 | `combat_stress` | not measured | not measured | not measured | not measured | not measured | not measured | not measured | not measured | not measured | not measured | not measured | not measured |
| 12 | `party_of_four` | not measured | not measured | not measured | not measured | not measured | not measured | not measured | not measured | not measured | not measured | not measured | not measured |

### Cold — medium — 844x390

| # | View | Label | Main calls | Main tris | Shadow calls | Shadow tris | Post calls | Post tris | Programs | Textures | Geometries | Attributed calls | Attributed tris |
| --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- |
| 1 | `hearthfen_square` | not measured | not measured | not measured | not measured | not measured | not measured | not measured | not measured | not measured | not measured | not measured | not measured |
| 2 | `forest_edge` | not measured | not measured | not measured | not measured | not measured | not measured | not measured | not measured | not measured | not measured | not measured | not measured |
| 3 | `harrenvale` | not measured | not measured | not measured | not measured | not measured | not measured | not measured | not measured | not measured | not measured | not measured | not measured |
| 4 | `mire` | not measured | not measured | not measured | not measured | not measured | not measured | not measured | not measured | not measured | not measured | not measured | not measured |
| 5 | `keep` | not measured | not measured | not measured | not measured | not measured | not measured | not measured | not measured | not measured | not measured | not measured | not measured |
| 6 | `waste` | not measured | not measured | not measured | not measured | not measured | not measured | not measured | not measured | not measured | not measured | not measured | not measured |
| 7 | `kingsroad_open` | not measured | not measured | not measured | not measured | not measured | not measured | not measured | not measured | not measured | not measured | not measured | not measured |
| 8 | `nursery_arena` | not measured | not measured | not measured | not measured | not measured | not measured | not measured | not measured | not measured | not measured | not measured | not measured |
| 9 | `kennel_runs` | not measured | not measured | not measured | not measured | not measured | not measured | not measured | not measured | not measured | not measured | not measured | not measured |
| 10 | `citadel_throne` | not measured | not measured | not measured | not measured | not measured | not measured | not measured | not measured | not measured | not measured | not measured | not measured |
| 11 | `combat_stress` | not measured | not measured | not measured | not measured | not measured | not measured | not measured | not measured | not measured | not measured | not measured | not measured |
| 12 | `party_of_four` | not measured | not measured | not measured | not measured | not measured | not measured | not measured | not measured | not measured | not measured | not measured | not measured |

### Cold — medium — 1280x720

| # | View | Label | Main calls | Main tris | Shadow calls | Shadow tris | Post calls | Post tris | Programs | Textures | Geometries | Attributed calls | Attributed tris |
| --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- |
| 1 | `hearthfen_square` | not measured | not measured | not measured | not measured | not measured | not measured | not measured | not measured | not measured | not measured | not measured | not measured |
| 2 | `forest_edge` | not measured | not measured | not measured | not measured | not measured | not measured | not measured | not measured | not measured | not measured | not measured | not measured |
| 3 | `harrenvale` | not measured | not measured | not measured | not measured | not measured | not measured | not measured | not measured | not measured | not measured | not measured | not measured |
| 4 | `mire` | not measured | not measured | not measured | not measured | not measured | not measured | not measured | not measured | not measured | not measured | not measured | not measured |
| 5 | `keep` | not measured | not measured | not measured | not measured | not measured | not measured | not measured | not measured | not measured | not measured | not measured | not measured |
| 6 | `waste` | not measured | not measured | not measured | not measured | not measured | not measured | not measured | not measured | not measured | not measured | not measured | not measured |
| 7 | `kingsroad_open` | not measured | not measured | not measured | not measured | not measured | not measured | not measured | not measured | not measured | not measured | not measured | not measured |
| 8 | `nursery_arena` | not measured | not measured | not measured | not measured | not measured | not measured | not measured | not measured | not measured | not measured | not measured | not measured |
| 9 | `kennel_runs` | not measured | not measured | not measured | not measured | not measured | not measured | not measured | not measured | not measured | not measured | not measured | not measured |
| 10 | `citadel_throne` | not measured | not measured | not measured | not measured | not measured | not measured | not measured | not measured | not measured | not measured | not measured | not measured |
| 11 | `combat_stress` | not measured | not measured | not measured | not measured | not measured | not measured | not measured | not measured | not measured | not measured | not measured | not measured |
| 12 | `party_of_four` | not measured | not measured | not measured | not measured | not measured | not measured | not measured | not measured | not measured | not measured | not measured | not measured |

### Cold — medium — 1920x1080

| # | View | Label | Main calls | Main tris | Shadow calls | Shadow tris | Post calls | Post tris | Programs | Textures | Geometries | Attributed calls | Attributed tris |
| --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- |
| 1 | `hearthfen_square` | not measured | not measured | not measured | not measured | not measured | not measured | not measured | not measured | not measured | not measured | not measured | not measured |
| 2 | `forest_edge` | not measured | not measured | not measured | not measured | not measured | not measured | not measured | not measured | not measured | not measured | not measured | not measured |
| 3 | `harrenvale` | not measured | not measured | not measured | not measured | not measured | not measured | not measured | not measured | not measured | not measured | not measured | not measured |
| 4 | `mire` | not measured | not measured | not measured | not measured | not measured | not measured | not measured | not measured | not measured | not measured | not measured | not measured |
| 5 | `keep` | not measured | not measured | not measured | not measured | not measured | not measured | not measured | not measured | not measured | not measured | not measured | not measured |
| 6 | `waste` | not measured | not measured | not measured | not measured | not measured | not measured | not measured | not measured | not measured | not measured | not measured | not measured |
| 7 | `kingsroad_open` | not measured | not measured | not measured | not measured | not measured | not measured | not measured | not measured | not measured | not measured | not measured | not measured |
| 8 | `nursery_arena` | not measured | not measured | not measured | not measured | not measured | not measured | not measured | not measured | not measured | not measured | not measured | not measured |
| 9 | `kennel_runs` | not measured | not measured | not measured | not measured | not measured | not measured | not measured | not measured | not measured | not measured | not measured | not measured |
| 10 | `citadel_throne` | not measured | not measured | not measured | not measured | not measured | not measured | not measured | not measured | not measured | not measured | not measured | not measured |
| 11 | `combat_stress` | not measured | not measured | not measured | not measured | not measured | not measured | not measured | not measured | not measured | not measured | not measured | not measured |
| 12 | `party_of_four` | not measured | not measured | not measured | not measured | not measured | not measured | not measured | not measured | not measured | not measured | not measured | not measured |

### Cold — high — 390x844

| # | View | Label | Main calls | Main tris | Shadow calls | Shadow tris | Post calls | Post tris | Programs | Textures | Geometries | Attributed calls | Attributed tris |
| --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- |
| 1 | `hearthfen_square` | not measured | not measured | not measured | not measured | not measured | not measured | not measured | not measured | not measured | not measured | not measured | not measured |
| 2 | `forest_edge` | not measured | not measured | not measured | not measured | not measured | not measured | not measured | not measured | not measured | not measured | not measured | not measured |
| 3 | `harrenvale` | not measured | not measured | not measured | not measured | not measured | not measured | not measured | not measured | not measured | not measured | not measured | not measured |
| 4 | `mire` | not measured | not measured | not measured | not measured | not measured | not measured | not measured | not measured | not measured | not measured | not measured | not measured |
| 5 | `keep` | not measured | not measured | not measured | not measured | not measured | not measured | not measured | not measured | not measured | not measured | not measured | not measured |
| 6 | `waste` | not measured | not measured | not measured | not measured | not measured | not measured | not measured | not measured | not measured | not measured | not measured | not measured |
| 7 | `kingsroad_open` | not measured | not measured | not measured | not measured | not measured | not measured | not measured | not measured | not measured | not measured | not measured | not measured |
| 8 | `nursery_arena` | not measured | not measured | not measured | not measured | not measured | not measured | not measured | not measured | not measured | not measured | not measured | not measured |
| 9 | `kennel_runs` | not measured | not measured | not measured | not measured | not measured | not measured | not measured | not measured | not measured | not measured | not measured | not measured |
| 10 | `citadel_throne` | not measured | not measured | not measured | not measured | not measured | not measured | not measured | not measured | not measured | not measured | not measured | not measured |
| 11 | `combat_stress` | not measured | not measured | not measured | not measured | not measured | not measured | not measured | not measured | not measured | not measured | not measured | not measured |
| 12 | `party_of_four` | not measured | not measured | not measured | not measured | not measured | not measured | not measured | not measured | not measured | not measured | not measured | not measured |

### Cold — high — 844x390

| # | View | Label | Main calls | Main tris | Shadow calls | Shadow tris | Post calls | Post tris | Programs | Textures | Geometries | Attributed calls | Attributed tris |
| --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- |
| 1 | `hearthfen_square` | not measured | not measured | not measured | not measured | not measured | not measured | not measured | not measured | not measured | not measured | not measured | not measured |
| 2 | `forest_edge` | not measured | not measured | not measured | not measured | not measured | not measured | not measured | not measured | not measured | not measured | not measured | not measured |
| 3 | `harrenvale` | not measured | not measured | not measured | not measured | not measured | not measured | not measured | not measured | not measured | not measured | not measured | not measured |
| 4 | `mire` | not measured | not measured | not measured | not measured | not measured | not measured | not measured | not measured | not measured | not measured | not measured | not measured |
| 5 | `keep` | not measured | not measured | not measured | not measured | not measured | not measured | not measured | not measured | not measured | not measured | not measured | not measured |
| 6 | `waste` | not measured | not measured | not measured | not measured | not measured | not measured | not measured | not measured | not measured | not measured | not measured | not measured |
| 7 | `kingsroad_open` | not measured | not measured | not measured | not measured | not measured | not measured | not measured | not measured | not measured | not measured | not measured | not measured |
| 8 | `nursery_arena` | not measured | not measured | not measured | not measured | not measured | not measured | not measured | not measured | not measured | not measured | not measured | not measured |
| 9 | `kennel_runs` | not measured | not measured | not measured | not measured | not measured | not measured | not measured | not measured | not measured | not measured | not measured | not measured |
| 10 | `citadel_throne` | not measured | not measured | not measured | not measured | not measured | not measured | not measured | not measured | not measured | not measured | not measured | not measured |
| 11 | `combat_stress` | not measured | not measured | not measured | not measured | not measured | not measured | not measured | not measured | not measured | not measured | not measured | not measured |
| 12 | `party_of_four` | not measured | not measured | not measured | not measured | not measured | not measured | not measured | not measured | not measured | not measured | not measured | not measured |

### Cold — high — 1280x720

| # | View | Label | Main calls | Main tris | Shadow calls | Shadow tris | Post calls | Post tris | Programs | Textures | Geometries | Attributed calls | Attributed tris |
| --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- |
| 1 | `hearthfen_square` | not measured | not measured | not measured | not measured | not measured | not measured | not measured | not measured | not measured | not measured | not measured | not measured |
| 2 | `forest_edge` | not measured | not measured | not measured | not measured | not measured | not measured | not measured | not measured | not measured | not measured | not measured | not measured |
| 3 | `harrenvale` | not measured | not measured | not measured | not measured | not measured | not measured | not measured | not measured | not measured | not measured | not measured | not measured |
| 4 | `mire` | not measured | not measured | not measured | not measured | not measured | not measured | not measured | not measured | not measured | not measured | not measured | not measured |
| 5 | `keep` | not measured | not measured | not measured | not measured | not measured | not measured | not measured | not measured | not measured | not measured | not measured | not measured |
| 6 | `waste` | not measured | not measured | not measured | not measured | not measured | not measured | not measured | not measured | not measured | not measured | not measured | not measured |
| 7 | `kingsroad_open` | not measured | not measured | not measured | not measured | not measured | not measured | not measured | not measured | not measured | not measured | not measured | not measured |
| 8 | `nursery_arena` | not measured | not measured | not measured | not measured | not measured | not measured | not measured | not measured | not measured | not measured | not measured | not measured |
| 9 | `kennel_runs` | not measured | not measured | not measured | not measured | not measured | not measured | not measured | not measured | not measured | not measured | not measured | not measured |
| 10 | `citadel_throne` | not measured | not measured | not measured | not measured | not measured | not measured | not measured | not measured | not measured | not measured | not measured | not measured |
| 11 | `combat_stress` | not measured | not measured | not measured | not measured | not measured | not measured | not measured | not measured | not measured | not measured | not measured | not measured |
| 12 | `party_of_four` | not measured | not measured | not measured | not measured | not measured | not measured | not measured | not measured | not measured | not measured | not measured | not measured |

### Cold — high — 1920x1080

| # | View | Label | Main calls | Main tris | Shadow calls | Shadow tris | Post calls | Post tris | Programs | Textures | Geometries | Attributed calls | Attributed tris |
| --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- |
| 1 | `hearthfen_square` | not measured | not measured | not measured | not measured | not measured | not measured | not measured | not measured | not measured | not measured | not measured | not measured |
| 2 | `forest_edge` | not measured | not measured | not measured | not measured | not measured | not measured | not measured | not measured | not measured | not measured | not measured | not measured |
| 3 | `harrenvale` | not measured | not measured | not measured | not measured | not measured | not measured | not measured | not measured | not measured | not measured | not measured | not measured |
| 4 | `mire` | not measured | not measured | not measured | not measured | not measured | not measured | not measured | not measured | not measured | not measured | not measured | not measured |
| 5 | `keep` | not measured | not measured | not measured | not measured | not measured | not measured | not measured | not measured | not measured | not measured | not measured | not measured |
| 6 | `waste` | not measured | not measured | not measured | not measured | not measured | not measured | not measured | not measured | not measured | not measured | not measured | not measured |
| 7 | `kingsroad_open` | not measured | not measured | not measured | not measured | not measured | not measured | not measured | not measured | not measured | not measured | not measured | not measured |
| 8 | `nursery_arena` | not measured | not measured | not measured | not measured | not measured | not measured | not measured | not measured | not measured | not measured | not measured | not measured |
| 9 | `kennel_runs` | not measured | not measured | not measured | not measured | not measured | not measured | not measured | not measured | not measured | not measured | not measured | not measured |
| 10 | `citadel_throne` | not measured | not measured | not measured | not measured | not measured | not measured | not measured | not measured | not measured | not measured | not measured | not measured |
| 11 | `combat_stress` | not measured | not measured | not measured | not measured | not measured | not measured | not measured | not measured | not measured | not measured | not measured | not measured |
| 12 | `party_of_four` | not measured | not measured | not measured | not measured | not measured | not measured | not measured | not measured | not measured | not measured | not measured | not measured |

## Warm, traversal and disposal runs

not measured

## Missing measurements

Cold matrix: 0 of 144 cells measured.

- not measured: 1 hearthfen_square / low / 390x844
- not measured: 2 forest_edge / low / 390x844
- not measured: 3 harrenvale / low / 390x844
- not measured: 4 mire / low / 390x844
- not measured: 5 keep / low / 390x844
- not measured: 6 waste / low / 390x844
- not measured: 7 kingsroad_open / low / 390x844
- not measured: 8 nursery_arena / low / 390x844
- not measured: 9 kennel_runs / low / 390x844
- not measured: 10 citadel_throne / low / 390x844
- not measured: 11 combat_stress / low / 390x844
- not measured: 12 party_of_four / low / 390x844
- not measured: 1 hearthfen_square / low / 844x390
- not measured: 2 forest_edge / low / 844x390
- not measured: 3 harrenvale / low / 844x390
- not measured: 4 mire / low / 844x390
- not measured: 5 keep / low / 844x390
- not measured: 6 waste / low / 844x390
- not measured: 7 kingsroad_open / low / 844x390
- not measured: 8 nursery_arena / low / 844x390
- not measured: 9 kennel_runs / low / 844x390
- not measured: 10 citadel_throne / low / 844x390
- not measured: 11 combat_stress / low / 844x390
- not measured: 12 party_of_four / low / 844x390
- not measured: 1 hearthfen_square / low / 1280x720
- not measured: 2 forest_edge / low / 1280x720
- not measured: 3 harrenvale / low / 1280x720
- not measured: 4 mire / low / 1280x720
- not measured: 5 keep / low / 1280x720
- not measured: 6 waste / low / 1280x720
- not measured: 7 kingsroad_open / low / 1280x720
- not measured: 8 nursery_arena / low / 1280x720
- not measured: 9 kennel_runs / low / 1280x720
- not measured: 10 citadel_throne / low / 1280x720
- not measured: 11 combat_stress / low / 1280x720
- not measured: 12 party_of_four / low / 1280x720
- not measured: 1 hearthfen_square / low / 1920x1080
- not measured: 2 forest_edge / low / 1920x1080
- not measured: 3 harrenvale / low / 1920x1080
- not measured: 4 mire / low / 1920x1080
- not measured: 5 keep / low / 1920x1080
- not measured: 6 waste / low / 1920x1080
- not measured: 7 kingsroad_open / low / 1920x1080
- not measured: 8 nursery_arena / low / 1920x1080
- not measured: 9 kennel_runs / low / 1920x1080
- not measured: 10 citadel_throne / low / 1920x1080
- not measured: 11 combat_stress / low / 1920x1080
- not measured: 12 party_of_four / low / 1920x1080
- not measured: 1 hearthfen_square / medium / 390x844
- not measured: 2 forest_edge / medium / 390x844
- not measured: 3 harrenvale / medium / 390x844
- not measured: 4 mire / medium / 390x844
- not measured: 5 keep / medium / 390x844
- not measured: 6 waste / medium / 390x844
- not measured: 7 kingsroad_open / medium / 390x844
- not measured: 8 nursery_arena / medium / 390x844
- not measured: 9 kennel_runs / medium / 390x844
- not measured: 10 citadel_throne / medium / 390x844
- not measured: 11 combat_stress / medium / 390x844
- not measured: 12 party_of_four / medium / 390x844
- not measured: 1 hearthfen_square / medium / 844x390
- not measured: 2 forest_edge / medium / 844x390
- not measured: 3 harrenvale / medium / 844x390
- not measured: 4 mire / medium / 844x390
- not measured: 5 keep / medium / 844x390
- not measured: 6 waste / medium / 844x390
- not measured: 7 kingsroad_open / medium / 844x390
- not measured: 8 nursery_arena / medium / 844x390
- not measured: 9 kennel_runs / medium / 844x390
- not measured: 10 citadel_throne / medium / 844x390
- not measured: 11 combat_stress / medium / 844x390
- not measured: 12 party_of_four / medium / 844x390
- not measured: 1 hearthfen_square / medium / 1280x720
- not measured: 2 forest_edge / medium / 1280x720
- not measured: 3 harrenvale / medium / 1280x720
- not measured: 4 mire / medium / 1280x720
- not measured: 5 keep / medium / 1280x720
- not measured: 6 waste / medium / 1280x720
- not measured: 7 kingsroad_open / medium / 1280x720
- not measured: 8 nursery_arena / medium / 1280x720
- not measured: 9 kennel_runs / medium / 1280x720
- not measured: 10 citadel_throne / medium / 1280x720
- not measured: 11 combat_stress / medium / 1280x720
- not measured: 12 party_of_four / medium / 1280x720
- not measured: 1 hearthfen_square / medium / 1920x1080
- not measured: 2 forest_edge / medium / 1920x1080
- not measured: 3 harrenvale / medium / 1920x1080
- not measured: 4 mire / medium / 1920x1080
- not measured: 5 keep / medium / 1920x1080
- not measured: 6 waste / medium / 1920x1080
- not measured: 7 kingsroad_open / medium / 1920x1080
- not measured: 8 nursery_arena / medium / 1920x1080
- not measured: 9 kennel_runs / medium / 1920x1080
- not measured: 10 citadel_throne / medium / 1920x1080
- not measured: 11 combat_stress / medium / 1920x1080
- not measured: 12 party_of_four / medium / 1920x1080
- not measured: 1 hearthfen_square / high / 390x844
- not measured: 2 forest_edge / high / 390x844
- not measured: 3 harrenvale / high / 390x844
- not measured: 4 mire / high / 390x844
- not measured: 5 keep / high / 390x844
- not measured: 6 waste / high / 390x844
- not measured: 7 kingsroad_open / high / 390x844
- not measured: 8 nursery_arena / high / 390x844
- not measured: 9 kennel_runs / high / 390x844
- not measured: 10 citadel_throne / high / 390x844
- not measured: 11 combat_stress / high / 390x844
- not measured: 12 party_of_four / high / 390x844
- not measured: 1 hearthfen_square / high / 844x390
- not measured: 2 forest_edge / high / 844x390
- not measured: 3 harrenvale / high / 844x390
- not measured: 4 mire / high / 844x390
- not measured: 5 keep / high / 844x390
- not measured: 6 waste / high / 844x390
- not measured: 7 kingsroad_open / high / 844x390
- not measured: 8 nursery_arena / high / 844x390
- not measured: 9 kennel_runs / high / 844x390
- not measured: 10 citadel_throne / high / 844x390
- not measured: 11 combat_stress / high / 844x390
- not measured: 12 party_of_four / high / 844x390
- not measured: 1 hearthfen_square / high / 1280x720
- not measured: 2 forest_edge / high / 1280x720
- not measured: 3 harrenvale / high / 1280x720
- not measured: 4 mire / high / 1280x720
- not measured: 5 keep / high / 1280x720
- not measured: 6 waste / high / 1280x720
- not measured: 7 kingsroad_open / high / 1280x720
- not measured: 8 nursery_arena / high / 1280x720
- not measured: 9 kennel_runs / high / 1280x720
- not measured: 10 citadel_throne / high / 1280x720
- not measured: 11 combat_stress / high / 1280x720
- not measured: 12 party_of_four / high / 1280x720
- not measured: 1 hearthfen_square / high / 1920x1080
- not measured: 2 forest_edge / high / 1920x1080
- not measured: 3 harrenvale / high / 1920x1080
- not measured: 4 mire / high / 1920x1080
- not measured: 5 keep / high / 1920x1080
- not measured: 6 waste / high / 1920x1080
- not measured: 7 kingsroad_open / high / 1920x1080
- not measured: 8 nursery_arena / high / 1920x1080
- not measured: 9 kennel_runs / high / 1920x1080
- not measured: 10 citadel_throne / high / 1920x1080
- not measured: 11 combat_stress / high / 1920x1080
- not measured: 12 party_of_four / high / 1920x1080

- not measured: warm run
- not measured: traversal run
- not measured: disposal run

- not measured: frame time, GPU memory, thermal behaviour (need DEVICE or DESKTOP evidence, README §6)
