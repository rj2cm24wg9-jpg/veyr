# Budget attribution — 2026-11-29

Evidence label: **HEADLESS** (headless Chromium on SwiftShader). Counts are valid; nothing here is a frame time and nothing here says how fast a device runs.

Source: cold runs at 1280x720, one new browser context per view, commit f276039. Method: `Docs/perf/README.md` §3 (per-pass counting; median of frames 31–40). Written by `web/scripts/bench/attribution.mjs` from the raw cells; no figure is estimated.

Categories are `userData.cat` on the mesh or its nearest tagged parent (`web/src/game/engine/tag.ts`); owners are `userData.owner` (a zone id or `shared`). "Attributed" is the share of main-pass and shadow-pass calls and triangles whose mesh has both. Post passes draw full-screen triangles and are listed by pass only.

## 1. Share attributed

| # | View | low calls | low tris | medium calls | medium tris | high calls | high tris |
| --- | --- | --- | --- | --- | --- | --- | --- |
| 1 | `hearthfen_square` | 100.0% | 100.0% | 100.0% | 100.0% | 100.0% | 100.0% |
| 2 | `forest_edge` | 100.0% | 100.0% | 100.0% | 100.0% | 100.0% | 100.0% |
| 3 | `harrenvale` | 100.0% | 100.0% | 100.0% | 100.0% | 100.0% | 100.0% |
| 4 | `mire` | 100.0% | 100.0% | 100.0% | 100.0% | 100.0% | 100.0% |
| 5 | `keep` | 100.0% | 100.0% | 100.0% | 100.0% | 100.0% | 100.0% |
| 6 | `waste` | 100.0% | 100.0% | 100.0% | 100.0% | 100.0% | 100.0% |
| 7 | `kingsroad_open` | 100.0% | 100.0% | 100.0% | 100.0% | 100.0% | 100.0% |
| 8 | `nursery_arena` | 100.0% | 100.0% | 100.0% | 100.0% | 96.1% | 99.6% |
| 9 | `kennel_runs` | 100.0% | 100.0% | 100.0% | 100.0% | 100.0% | 100.0% |
| 10 | `citadel_throne` | 100.0% | 100.0% | 100.0% | 100.0% | 100.0% | 100.0% |
| 11 | `combat_stress` | 100.0% | 100.0% | 100.0% | 100.0% | 100.0% | 100.0% |
| 12 | `party_of_four` | 100.0% | 100.0% | 100.0% | 100.0% | 100.0% | 100.0% |

Lowest share in any measured cell: **96.1%** (the card asks for at least 95%).

## 2. Calls and triangles by pass

### low

| # | View | `main` | `shadow` | `ui` | Programs |
| --- | --- | --- | --- | --- | --- |
| 1 | `hearthfen_square` | 161 / 646,064 | 0 / 0 | 0 / 0 | 33 |
| 2 | `forest_edge` | 226 / 754,906 | 0 / 0 | 0 / 0 | 34 |
| 3 | `harrenvale` | 221 / 407,231 | 0 / 0 | 0 / 0 | 35 |
| 4 | `mire` | 162 / 221,151 | 0 / 0 | 0 / 0 | 37 |
| 5 | `keep` | 154 / 111,021 | 0 / 0 | 0 / 0 | 35 |
| 6 | `waste` | 266 / 336,830 | 0 / 0 | 0 / 0 | 42 |
| 7 | `kingsroad_open` | 233 / 761,698 | 0 / 0 | 0 / 0 | 34 |
| 8 | `nursery_arena` | 68 / 34,507 | 0 / 0 | 0 / 0 | 31 |
| 9 | `kennel_runs` | 67 / 72,914 | 0 / 0 | 0 / 0 | 32 |
| 10 | `citadel_throne` | 180 / 91,611 | 0 / 0 | 0 / 0 | 39 |
| 11 | `combat_stress` | 160 / 312,878 | 0 / 0 | 0 / 0 | 36 |
| 12 | `party_of_four` | 182 / 658,079 | 0 / 0 | 0 / 0 | 33 |

### medium

| # | View | `main` | `shadow` | `ui` | `post:0:input` | `post:2:bloom` | `post:3:output` | `post:4:grade` | Programs |
| --- | --- | --- | --- | --- | --- | --- | --- | --- | --- |
| 1 | `hearthfen_square` | 169 / 692,396 | 164 / 283,147 | 0 / 0 | 1 / 1 | 13 / 13 | 1 / 1 | 1 / 1 | 65 |
| 2 | `forest_edge` | 240 / 1,107,826 | 241 / 308,126 | 0 / 0 | 1 / 1 | 13 / 13 | 1 / 1 | 1 / 1 | 70 |
| 3 | `harrenvale` | 230 / 567,969 | 178 / 204,493 | 0 / 0 | 1 / 1 | 13 / 13 | 1 / 1 | 1 / 1 | 69 |
| 4 | `mire` | 163 / 222,339 | 109 / 109,743 | 0 / 0 | 1 / 1 | 13 / 13 | 1 / 1 | 1 / 1 | 67 |
| 5 | `keep` | 154 / 111,021 | 147 / 87,971 | 0 / 0 | 1 / 1 | 13 / 13 | 1 / 1 | 1 / 1 | 59 |
| 6 | `waste` | 266 / 336,830 | 163 / 193,228 | 0 / 0 | 1 / 1 | 13 / 13 | 1 / 1 | 1 / 1 | 68 |
| 7 | `kingsroad_open` | 247 / 1,151,350 | 158 / 282,247 | 0 / 0 | 1 / 1 | 13 / 13 | 1 / 1 | 1 / 1 | 72 |
| 8 | `nursery_arena` | 68 / 34,507 | 71 / 32,519 | 0 / 0 | 1 / 1 | 13 / 13 | 1 / 1 | 1 / 1 | 56 |
| 9 | `kennel_runs` | 67 / 72,914 | 58 / 50,100 | 0 / 0 | 1 / 1 | 13 / 13 | 1 / 1 | 1 / 1 | 55 |
| 10 | `citadel_throne` | 180 / 91,611 | 123 / 64,469 | 0 / 0 | 1 / 1 | 13 / 13 | 1 / 1 | 1 / 1 | 62 |
| 11 | `combat_stress` | 171 / 403,318 | 134 / 230,662 | 0 / 0 | 1 / 1 | 13 / 13 | 1 / 1 | 1 / 1 | 67 |
| 12 | `party_of_four` | 190 / 704,411 | 185 / 295,162 | 0 / 0 | 1 / 1 | 13 / 13 | 1 / 1 | 1 / 1 | 65 |

### high

| # | View | `main` | `shadow` | `ui` | `post:0:input` | `post:1:gtao` | `post:2:bloom` | `post:3:output` | `post:4:grade` | Programs |
| --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- |
| 1 | `hearthfen_square` | 170 / 749,276 | 180 / 311,881 | 0 / 0 | 1 / 1 | 4 / 4 | 13 / 13 | 1 / 1 | 1 / 1 | 69 |
| 2 | `forest_edge` | 246 / 1,234,852 | 257 / 386,911 | 0 / 0 | 1 / 1 | 4 / 4 | 13 / 13 | 1 / 1 | 1 / 1 | 73 |
| 3 | `harrenvale` | 240 / 859,687 | 189 / 213,603 | 0 / 0 | 1 / 1 | 4 / 4 | 13 / 13 | 1 / 1 | 1 / 1 | 73 |
| 4 | `mire` | 166 / 226,767 | 125 / 117,338 | 0 / 0 | 1 / 1 | 4 / 4 | 13 / 13 | 1 / 1 | 1 / 1 | 71 |
| 5 | `keep` | 154 / 111,021 | 149 / 88,211 | 0 / 0 | 1 / 1 | 4 / 4 | 13 / 13 | 1 / 1 | 1 / 1 | 63 |
| 6 | `waste` | 266 / 336,830 | 173 / 193,492 | 0 / 0 | 1 / 1 | 4 / 4 | 13 / 13 | 1 / 1 | 1 / 1 | 72 |
| 7 | `kingsroad_open` | 255 / 1,287,400 | 177 / 284,569 | 0 / 0 | 1 / 1 | 4 / 4 | 13 / 13 | 1 / 1 | 1 / 1 | 76 |
| 8 | `nursery_arena` | 68 / 34,507 | 84 / 32,987 | 0 / 0 | 1 / 1 | 4 / 4 | 13 / 13 | 1 / 1 | 1 / 1 | 59 |
| 9 | `kennel_runs` | 67 / 72,914 | 63 / 53,488 | 0 / 0 | 1 / 1 | 4 / 4 | 13 / 13 | 1 / 1 | 1 / 1 | 60 |
| 10 | `citadel_throne` | 180 / 91,611 | 126 / 64,917 | 0 / 0 | 1 / 1 | 4 / 4 | 13 / 13 | 1 / 1 | 1 / 1 | 66 |
| 11 | `combat_stress` | 173 / 412,768 | 141 / 247,920 | 0 / 0 | 1 / 1 | 4 / 4 | 13 / 13 | 1 / 1 | 1 / 1 | 71 |
| 12 | `party_of_four` | 191 / 761,291 | 202 / 319,839 | 0 / 0 | 1 / 1 | 4 / 4 | 13 / 13 | 1 / 1 | 1 / 1 | 69 |

## 3. Calls and triangles by category (main and shadow passes together)

### low

| # | View | terrain | foliage | building | prop | actor | fx | water | sky | ui | untagged |
| --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- |
| 1 | `hearthfen_square` | 1 / 49,416 | 17 / 436,056 | 7 / 10,004 | 14 / 76,690 | 115 / 64,154 | 3 / 0 | 2 / 192 | 2 / 9,552 | 0 / 0 | 0 / 0 |
| 2 | `forest_edge` | 1 / 49,416 | 19 / 462,535 | 6 / 9,664 | 27 / 132,610 | 166 / 90,937 | 3 / 0 | 2 / 192 | 2 / 9,552 | 0 / 0 | 0 / 0 |
| 3 | `harrenvale` | 1 / 53,760 | 11 / 126,464 | 9 / 40,016 | 46 / 92,230 | 147 / 90,907 | 4 / 0 | 1 / 2 | 2 / 3,852 | 0 / 0 | 0 / 0 |
| 4 | `mire` | 1 / 28,672 | 19 / 93,932 | 7 / 14,852 | 38 / 26,762 | 88 / 55,411 | 7 / 560 | 1 / 2 | 1 / 960 | 0 / 0 | 0 / 0 |
| 5 | `keep` | 0 / 0 | 0 / 0 | 6 / 11,170 | 8 / 25,258 | 133 / 73,081 | 5 / 0 | 0 / 0 | 2 / 1,512 | 0 / 0 | 0 / 0 |
| 6 | `waste` | 1 / 29,640 | 1 / 80,892 | 3 / 4,872 | 35 / 103,222 | 212 / 116,956 | 13 / 288 | 0 / 0 | 1 / 960 | 0 / 0 | 0 / 0 |
| 7 | `kingsroad_open` | 1 / 49,416 | 22 / 502,070 | 9 / 10,156 | 76 / 126,066 | 118 / 64,246 | 3 / 0 | 2 / 192 | 2 / 9,552 | 0 / 0 | 0 / 0 |
| 8 | `nursery_arena` | 0 / 0 | 0 / 0 | 3 / 736 | 13 / 2,724 | 48 / 30,087 | 3 / 0 | 0 / 0 | 1 / 960 | 0 / 0 | 0 / 0 |
| 9 | `kennel_runs` | 0 / 0 | 0 / 0 | 6 / 4,836 | 9 / 42,728 | 47 / 24,390 | 4 / 0 | 0 / 0 | 1 / 960 | 0 / 0 | 0 / 0 |
| 10 | `citadel_throne` | 0 / 0 | 0 / 0 | 2 / 4,224 | 2 / 6,906 | 171 / 79,521 | 4 / 0 | 0 / 0 | 1 / 960 | 0 / 0 | 0 / 0 |
| 11 | `combat_stress` | 1 / 23,040 | 17 / 176,312 | 7 / 2,792 | 42 / 57,408 | 86 / 51,998 | 6 / 368 | 0 / 0 | 1 / 960 | 0 / 0 | 0 / 0 |
| 12 | `party_of_four` | 1 / 49,416 | 17 / 436,056 | 7 / 10,004 | 14 / 76,690 | 136 / 76,169 | 3 / 0 | 2 / 192 | 2 / 9,552 | 0 / 0 | 0 / 0 |

### medium

| # | View | terrain | foliage | building | prop | actor | fx | water | sky | ui | untagged |
| --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- |
| 1 | `hearthfen_square` | 1 / 49,416 | 35 / 649,961 | 14 / 19,336 | 44 / 118,194 | 233 / 128,400 | 5 / 576 | 2 / 192 | 2 / 9,552 | 0 / 0 | 0 / 0 |
| 2 | `forest_edge` | 1 / 49,416 | 39 / 969,746 | 14 / 19,364 | 74 / 184,952 | 344 / 182,154 | 5 / 576 | 2 / 192 | 2 / 9,552 | 0 / 0 | 0 / 0 |
| 3 | `harrenvale` | 1 / 53,760 | 26 / 343,530 | 17 / 77,348 | 57 / 111,952 | 300 / 182,018 | 4 / 0 | 1 / 2 | 2 / 3,852 | 0 / 0 | 0 / 0 |
| 4 | `mire` | 1 / 28,672 | 30 / 121,692 | 13 / 25,348 | 45 / 44,514 | 175 / 111,038 | 7 / 560 | 1 / 2 | 1 / 960 | 0 / 0 | 0 / 0 |
| 5 | `keep` | 0 / 0 | 0 / 0 | 9 / 13,388 | 16 / 37,570 | 269 / 146,522 | 5 / 0 | 0 / 0 | 2 / 1,512 | 0 / 0 | 0 / 0 |
| 6 | `waste` | 1 / 29,640 | 1 / 80,892 | 6 / 9,744 | 44 / 204,838 | 365 / 203,768 | 13 / 288 | 0 / 0 | 1 / 960 | 0 / 0 | 0 / 0 |
| 7 | `kingsroad_open` | 1 / 49,416 | 44 / 1,043,721 | 16 / 19,488 | 103 / 182,690 | 235 / 128,464 | 5 / 576 | 2 / 192 | 2 / 9,552 | 0 / 0 | 0 / 0 |
| 8 | `nursery_arena` | 0 / 0 | 0 / 0 | 8 / 2,260 | 29 / 3,544 | 98 / 60,262 | 3 / 0 | 0 / 0 | 1 / 960 | 0 / 0 | 0 / 0 |
| 9 | `kennel_runs` | 0 / 0 | 0 / 0 | 10 / 8,084 | 15 / 65,006 | 95 / 48,964 | 4 / 0 | 0 / 0 | 1 / 960 | 0 / 0 | 0 / 0 |
| 10 | `citadel_throne` | 0 / 0 | 0 / 0 | 2 / 4,224 | 3 / 7,758 | 293 / 143,138 | 4 / 0 | 0 / 0 | 1 / 960 | 0 / 0 | 0 / 0 |
| 11 | `combat_stress` | 1 / 23,040 | 40 / 415,932 | 12 / 5,560 | 68 / 83,660 | 177 / 104,460 | 6 / 368 | 0 / 0 | 1 / 960 | 0 / 0 | 0 / 0 |
| 12 | `party_of_four` | 1 / 49,416 | 35 / 649,961 | 14 / 19,336 | 44 / 118,194 | 275 / 152,430 | 5 / 576 | 2 / 192 | 2 / 9,552 | 0 / 0 | 0 / 0 |

### high

| # | View | terrain | foliage | building | prop | actor | fx | water | sky | ui | untagged |
| --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- |
| 1 | `hearthfen_square` | 1 / 49,416 | 38 / 729,676 | 16 / 19,716 | 55 / 119,712 | 233 / 128,400 | 5 / 576 | 2 / 192 | 2 / 9,552 | 0 / 0 | 0 / 0 |
| 2 | `forest_edge` | 1 / 49,416 | 52 / 1,179,759 | 15 / 19,376 | 82 / 185,832 | 346 / 182,234 | 5 / 576 | 2 / 192 | 2 / 9,552 | 0 / 0 | 0 / 0 |
| 3 | `harrenvale` | 1 / 53,760 | 38 / 643,914 | 17 / 77,348 | 66 / 112,112 | 306 / 182,426 | 4 / 0 | 1 / 2 | 2 / 3,852 | 0 / 0 | 0 / 0 |
| 4 | `mire` | 1 / 28,672 | 35 / 129,708 | 13 / 25,348 | 50 / 46,763 | 182 / 111,802 | 7 / 560 | 1 / 2 | 1 / 960 | 0 / 0 | 0 / 0 |
| 5 | `keep` | 0 / 0 | 0 / 0 | 9 / 13,388 | 16 / 37,570 | 271 / 146,762 | 5 / 0 | 0 / 0 | 2 / 1,512 | 0 / 0 | 0 / 0 |
| 6 | `waste` | 1 / 29,640 | 1 / 80,892 | 6 / 9,744 | 51 / 204,998 | 366 / 203,800 | 13 / 288 | 0 / 0 | 1 / 960 | 0 / 0 | 0 / 0 |
| 7 | `kingsroad_open` | 1 / 49,416 | 52 / 1,179,771 | 16 / 19,488 | 118 / 184,482 | 236 / 128,492 | 5 / 576 | 2 / 192 | 2 / 9,552 | 0 / 0 | 0 / 0 |
| 8 | `nursery_arena` | 0 / 0 | 0 / 0 | 8 / 2,260 | 34 / 3,632 | 100 / 60,350 | 3 / 0 | 0 / 0 | 1 / 960 | 0 / 0 | 6 / 292 |
| 9 | `kennel_runs` | 0 / 0 | 0 / 0 | 10 / 8,084 | 20 / 68,394 | 95 / 48,964 | 4 / 0 | 0 / 0 | 1 / 960 | 0 / 0 | 0 / 0 |
| 10 | `citadel_throne` | 0 / 0 | 0 / 0 | 3 / 4,432 | 3 / 7,758 | 295 / 143,378 | 4 / 0 | 0 / 0 | 1 / 960 | 0 / 0 | 0 / 0 |
| 11 | `combat_stress` | 1 / 23,040 | 43 / 441,636 | 12 / 5,560 | 70 / 84,496 | 179 / 104,544 | 6 / 368 | 0 / 0 | 1 / 960 | 0 / 0 | 0 / 0 |
| 12 | `party_of_four` | 1 / 49,416 | 38 / 743,873 | 16 / 19,716 | 56 / 119,832 | 275 / 152,430 | 5 / 576 | 2 / 192 | 2 / 9,552 | 0 / 0 | 0 / 0 |

### By owner (low)

| # | View | Owners (calls / triangles) |
| --- | --- | --- |
| 1 | `hearthfen_square` | `shared` 4 / 960; `over` 157 / 645,104 |
| 2 | `forest_edge` | `shared` 4 / 960; `over` 222 / 753,946 |
| 3 | `harrenvale` | `shared` 4 / 960; `kingdom` 217 / 406,271 |
| 4 | `mire` | `shared` 4 / 960; `mire` 158 / 220,191 |
| 5 | `keep` | `shared` 4 / 960; `keep` 150 / 110,061 |
| 6 | `waste` | `shared` 4 / 960; `waste` 262 / 335,870 |
| 7 | `kingsroad_open` | `shared` 4 / 960; `over` 229 / 760,738 |
| 8 | `nursery_arena` | `shared` 4 / 960; `castle` 64 / 33,547 |
| 9 | `kennel_runs` | `shared` 4 / 960; `kennel` 63 / 71,954 |
| 10 | `citadel_throne` | `shared` 4 / 960; `citadel` 176 / 90,651 |
| 11 | `combat_stress` | `shared` 4 / 960; `hunt` 156 / 311,918 |
| 12 | `party_of_four` | `shared` 4 / 960; `over` 178 / 657,119 |

## 4. The 20 heaviest meshes per view (low, by triangles)

Rows are draws summed by pass, category, owner and mesh name; `inst` is the instance count summed over those draws.

### View 1 `hearthfen_square`

| Mesh | Category | Owner | Pass | Calls | Triangles | Instances |
| --- | --- | --- | --- | --- | --- | --- |
| `overworld>BufferGeometry/MeshLambertMaterial` | foliage | over | main | 11 | 356,094 | 3,001 |
| `leaf` | foliage | over | main | 6 | 79,962 | 6 |
| `flat` | prop | over | main | 7 | 56,514 | 7 |
| `terrain` | terrain | over | main | 1 | 49,416 | 1 |
| `bark` | prop | over | main | 1 | 17,376 | 1 |
| `Rogue_Body` | actor | over | main | 8 | 9,376 | 8 |
| `far` | sky | over | main | 1 | 8,592 | 1 |
| `Wolf_1` | actor | over | main | 5 | 6,490 | 5 |
| `stone` | building | over | main | 1 | 4,776 | 1 |
| `Rogue_ArmLeft` | actor | over | main | 8 | 4,640 | 8 |
| `Rogue_ArmRight` | actor | over | main | 8 | 4,640 | 8 |
| `Rogue_Head` | actor | over | main | 4 | 4,460 | 4 |
| `Rogue_LegLeft` | actor | over | main | 8 | 3,264 | 8 |
| `Rogue_LegRight` | actor | over | main | 8 | 3,264 | 8 |
| `Wolf_2` | actor | over | main | 5 | 3,150 | 5 |
| `Barbarian_Head` | actor | over | main | 3 | 3,099 | 3 |
| `Rogue_Head_Hooded` | actor | over | main | 4 | 3,092 | 4 |
| `Barbarian_Body` | actor | over | main | 3 | 3,012 | 3 |
| `metal` | prop | over | main | 1 | 2,716 | 1 |
| `planks` | building | over | main | 1 | 1,988 | 1 |

### View 2 `forest_edge`

| Mesh | Category | Owner | Pass | Calls | Triangles | Instances |
| --- | --- | --- | --- | --- | --- | --- |
| `overworld>BufferGeometry/MeshLambertMaterial` | foliage | over | main | 11 | 336,438 | 3,084 |
| `leaf` | foliage | over | main | 8 | 126,097 | 8 |
| `flat` | prop | over | main | 9 | 110,866 | 9 |
| `terrain` | terrain | over | main | 1 | 49,416 | 1 |
| `bark` | prop | over | main | 1 | 17,376 | 1 |
| `Rogue_Body` | actor | over | main | 10 | 11,720 | 10 |
| `Wolf_1` | actor | over | main | 7 | 9,086 | 7 |
| `far` | sky | over | main | 1 | 8,592 | 1 |
| `Rogue_Head` | actor | over | main | 6 | 6,690 | 6 |
| `Rogue_ArmLeft` | actor | over | main | 10 | 5,800 | 10 |
| `Rogue_ArmRight` | actor | over | main | 10 | 5,800 | 10 |
| `stone` | building | over | main | 1 | 4,776 | 1 |
| `Wolf_2` | actor | over | main | 7 | 4,410 | 7 |
| `Rogue_LegLeft` | actor | over | main | 10 | 4,080 | 10 |
| `Rogue_LegRight` | actor | over | main | 10 | 4,080 | 10 |
| `Stag_Horns` | actor | over | main | 2 | 3,232 | 2 |
| `Rogue_Head_Hooded` | actor | over | main | 4 | 3,092 | 4 |
| `metal` | prop | over | main | 1 | 2,716 | 1 |
| `Deer_2` | actor | over | main | 2 | 2,620 | 2 |
| `Knight_Body` | actor | over | main | 2 | 2,104 | 2 |

### View 3 `harrenvale`

| Mesh | Category | Owner | Pass | Calls | Triangles | Instances |
| --- | --- | --- | --- | --- | --- | --- |
| `kingdom>BufferGeometry/MeshLambertMaterial` | foliage | kingdom | main | 6 | 84,150 | 610 |
| `flat` | prop | kingdom | main | 6 | 69,250 | 6 |
| `terrain` | terrain | kingdom | main | 1 | 53,760 | 1 |
| `leaf` | foliage | kingdom | main | 5 | 42,314 | 5 |
| `stone` | building | kingdom | main | 1 | 17,860 | 1 |
| `Rogue_Body` | actor | kingdom | main | 14 | 16,408 | 14 |
| `metal` | prop | kingdom | main | 1 | 10,106 | 1 |
| `Rogue_ArmLeft` | actor | kingdom | main | 14 | 8,120 | 14 |
| `Rogue_ArmRight` | actor | kingdom | main | 14 | 8,120 | 14 |
| `Rogue_Head` | actor | kingdom | main | 7 | 7,805 | 7 |
| `stoneGrey` | building | kingdom | main | 1 | 7,464 | 1 |
| `kingdom>BufferGeometry/MeshLambertMaterial` | actor | kingdom | main | 3 | 7,146 | 3 |
| `planks` | building | kingdom | main | 1 | 5,904 | 1 |
| `Rogue_LegLeft` | actor | kingdom | main | 14 | 5,712 | 14 |
| `Rogue_LegRight` | actor | kingdom | main | 14 | 5,712 | 14 |
| `bark` | prop | kingdom | main | 1 | 5,436 | 1 |
| `Rogue_Head_Hooded` | actor | kingdom | main | 7 | 5,411 | 7 |
| `kingdom>BufferGeometry/MeshLambertMaterial` | prop | kingdom | main | 10 | 4,048 | 10 |
| `Barbarian_Head` | actor | kingdom | main | 3 | 3,099 | 3 |
| `Barbarian_Body` | actor | kingdom | main | 3 | 3,012 | 3 |

### View 4 `mire`

| Mesh | Category | Owner | Pass | Calls | Triangles | Instances |
| --- | --- | --- | --- | --- | --- | --- |
| `mire>BufferGeometry/MeshLambertMaterial` | foliage | mire | main | 12 | 76,644 | 513 |
| `terrain` | terrain | mire | main | 1 | 28,672 | 1 |
| `dead` | foliage | mire | main | 7 | 17,288 | 7 |
| `flat` | prop | mire | main | 6 | 13,128 | 6 |
| `Rogue_Body` | actor | mire | main | 9 | 10,548 | 9 |
| `mire>BufferGeometry/MeshLambertMaterial` | actor | mire | main | 4 | 8,648 | 4 |
| `Rogue_ArmLeft` | actor | mire | main | 9 | 5,220 | 9 |
| `Rogue_ArmRight` | actor | mire | main | 9 | 5,220 | 9 |
| `bark` | prop | mire | main | 1 | 5,204 | 1 |
| `metal` | prop | mire | main | 1 | 4,840 | 1 |
| `stoneGrey` | building | mire | main | 1 | 4,696 | 1 |
| `Rogue_Head` | actor | mire | main | 4 | 4,460 | 4 |
| `planks` | building | mire | main | 1 | 3,936 | 1 |
| `Rogue_Head_Hooded` | actor | mire | main | 5 | 3,865 | 5 |
| `stoneDark` | building | mire | main | 1 | 3,688 | 1 |
| `Rogue_LegLeft` | actor | mire | main | 9 | 3,672 | 9 |
| `Rogue_LegRight` | actor | mire | main | 9 | 3,672 | 9 |
| `mire>BufferGeometry/MeshLambertMaterial` | prop | mire | main | 3 | 2,870 | 3 |
| `Mage_Body` | actor | mire | main | 2 | 2,460 | 2 |
| `Mage_Head` | actor | mire | main | 2 | 2,054 | 2 |

### View 5 `keep`

| Mesh | Category | Owner | Pass | Calls | Triangles | Instances |
| --- | --- | --- | --- | --- | --- | --- |
| `flat` | prop | keep | main | 1 | 12,900 | 1 |
| `metal` | prop | keep | main | 1 | 11,008 | 1 |
| `Knight_Body` | actor | keep | main | 10 | 10,520 | 10 |
| `Knight_Head` | actor | keep | main | 10 | 9,560 | 10 |
| `stoneDark` | building | keep | main | 1 | 8,684 | 1 |
| `Knight_ArmLeft` | actor | keep | main | 10 | 5,940 | 10 |
| `Knight_ArmRight` | actor | keep | main | 10 | 5,940 | 10 |
| `Knight_Helmet` | actor | keep | main | 10 | 4,800 | 10 |
| `Knight_LegLeft` | actor | keep | main | 10 | 4,760 | 10 |
| `Knight_LegRight` | actor | keep | main | 10 | 4,760 | 10 |
| `Skeleton_Minion_Body` | actor | keep | main | 2 | 3,536 | 2 |
| `Skeleton_Rogue_Body` | actor | keep | main | 2 | 2,500 | 2 |
| `Skeleton_Rogue_LegLeft` | actor | keep | main | 2 | 1,400 | 2 |
| `Skeleton_Rogue_LegRight` | actor | keep | main | 2 | 1,400 | 2 |
| `Skeleton_Rogue_ArmLeft` | actor | keep | main | 2 | 1,384 | 2 |
| `Skeleton_Rogue_ArmRight` | actor | keep | main | 2 | 1,384 | 2 |
| `stoneGrey` | building | keep | main | 1 | 1,350 | 1 |
| `Skeleton_Minion_ArmLeft` | actor | keep | main | 2 | 1,288 | 2 |
| `Skeleton_Minion_ArmRight` | actor | keep | main | 2 | 1,288 | 2 |
| `Skeleton_Minion_LegLeft` | actor | keep | main | 2 | 1,204 | 2 |

### View 6 `waste`

| Mesh | Category | Owner | Pass | Calls | Triangles | Instances |
| --- | --- | --- | --- | --- | --- | --- |
| `flat` | prop | waste | main | 1 | 89,240 | 1 |
| `grass` | foliage | waste | main | 1 | 80,892 | 1 |
| `terrain` | terrain | waste | main | 1 | 29,640 | 1 |
| `bark` | prop | waste | main | 1 | 12,124 | 1 |
| `Skeleton_Rogue_Body` | actor | waste | main | 7 | 8,750 | 7 |
| `Skeleton_Rogue_LegLeft` | actor | waste | main | 7 | 4,900 | 7 |
| `Skeleton_Rogue_LegRight` | actor | waste | main | 7 | 4,900 | 7 |
| `Skeleton_Rogue_ArmLeft` | actor | waste | main | 7 | 4,844 | 7 |
| `Skeleton_Rogue_ArmRight` | actor | waste | main | 7 | 4,844 | 7 |
| `Rogue_Body` | actor | waste | main | 4 | 4,688 | 4 |
| `Skeleton_Warrior_Body` | actor | waste | main | 4 | 4,520 | 4 |
| `Barbarian_Head` | actor | waste | main | 4 | 4,132 | 4 |
| `Barbarian_Body` | actor | waste | main | 4 | 4,016 | 4 |
| `Skeleton_Warrior_LegLeft` | actor | waste | main | 4 | 3,568 | 4 |
| `Skeleton_Minion_Body` | actor | waste | main | 2 | 3,536 | 2 |
| `Skeleton_Rogue_Hood` | actor | waste | main | 7 | 3,430 | 7 |
| `Rogue_Head` | actor | waste | main | 3 | 3,345 | 3 |
| `Skeleton_Warrior_Helmet` | actor | waste | main | 4 | 3,320 | 4 |
| `Skeleton_Rogue_Head` | actor | waste | main | 7 | 2,898 | 7 |
| `Skeleton_Warrior_LegRight` | actor | waste | main | 4 | 2,800 | 4 |

### View 7 `kingsroad_open`

| Mesh | Category | Owner | Pass | Calls | Triangles | Instances |
| --- | --- | --- | --- | --- | --- | --- |
| `overworld>BufferGeometry/MeshLambertMaterial` | foliage | over | main | 14 | 373,932 | 4,584 |
| `leaf` | foliage | over | main | 8 | 128,138 | 8 |
| `flat` | prop | over | main | 9 | 98,462 | 9 |
| `terrain` | terrain | over | main | 1 | 49,416 | 1 |
| `bark` | prop | over | main | 1 | 17,376 | 1 |
| `Rogue_Body` | actor | over | main | 8 | 9,376 | 8 |
| `far` | sky | over | main | 1 | 8,592 | 1 |
| `Wolf_1` | actor | over | main | 5 | 6,490 | 5 |
| `overworld>BufferGeometry/MeshLambertMaterial` | prop | over | main | 22 | 5,908 | 22 |
| `stone` | building | over | main | 1 | 4,776 | 1 |
| `Rogue_ArmLeft` | actor | over | main | 8 | 4,640 | 8 |
| `Rogue_ArmRight` | actor | over | main | 8 | 4,640 | 8 |
| `Rogue_Head` | actor | over | main | 4 | 4,460 | 4 |
| `Rogue_LegLeft` | actor | over | main | 8 | 3,264 | 8 |
| `Rogue_LegRight` | actor | over | main | 8 | 3,264 | 8 |
| `Wolf_2` | actor | over | main | 5 | 3,150 | 5 |
| `Barbarian_Head` | actor | over | main | 3 | 3,099 | 3 |
| `Rogue_Head_Hooded` | actor | over | main | 4 | 3,092 | 4 |
| `Barbarian_Body` | actor | over | main | 3 | 3,012 | 3 |
| `metal` | prop | over | main | 1 | 2,716 | 1 |

### View 8 `nursery_arena`

| Mesh | Category | Owner | Pass | Calls | Triangles | Instances |
| --- | --- | --- | --- | --- | --- | --- |
| `dungeon>BufferGeometry/MeshLambertMaterial` | actor | castle | main | 1 | 5,052 | 1 |
| `Knight_Body` | actor | castle | main | 4 | 4,208 | 4 |
| `Knight_Head` | actor | castle | main | 4 | 3,824 | 4 |
| `Knight_ArmLeft` | actor | castle | main | 4 | 2,376 | 4 |
| `Knight_ArmRight` | actor | castle | main | 4 | 2,376 | 4 |
| `flat` | prop | castle | main | 1 | 2,172 | 1 |
| `Knight_Helmet` | actor | castle | main | 4 | 1,920 | 4 |
| `Knight_LegLeft` | actor | castle | main | 4 | 1,904 | 4 |
| `Knight_LegRight` | actor | castle | main | 4 | 1,904 | 4 |
| `Horse_1` | actor | castle | main | 1 | 1,532 | 1 |
| `Rogue_Body` | actor | castle | main | 1 | 1,172 | 1 |
| `sky` | sky | shared | main | 1 | 960 | 1 |
| `Rogue_Head_Hooded` | actor | castle | main | 1 | 773 | 1 |
| `Rogue_ArmLeft` | actor | castle | main | 1 | 580 | 1 |
| `Rogue_ArmRight` | actor | castle | main | 1 | 580 | 1 |
| `stone` | building | castle | main | 1 | 516 | 1 |
| `Rogue_LegLeft` | actor | castle | main | 1 | 408 | 1 |
| `Rogue_LegRight` | actor | castle | main | 1 | 408 | 1 |
| `Knight_Cape` | actor | castle | main | 4 | 336 | 4 |
| `Horse_2` | actor | castle | main | 1 | 254 | 1 |

### View 9 `kennel_runs`

| Mesh | Category | Owner | Pass | Calls | Triangles | Instances |
| --- | --- | --- | --- | --- | --- | --- |
| `flat` | prop | kennel | main | 1 | 19,740 | 1 |
| `metal` | prop | kennel | main | 1 | 18,252 | 1 |
| `Cube_2` | actor | kennel | main | 6 | 6,540 | 6 |
| `Cube_1` | actor | kennel | main | 6 | 4,392 | 6 |
| `kennel>BufferGeometry/MeshLambertMaterial` | actor | kennel | main | 1 | 3,736 | 1 |
| `bark` | prop | kennel | main | 1 | 3,192 | 1 |
| `stoneDark` | building | kennel | main | 1 | 2,020 | 1 |
| `Rogue_Body` | actor | kennel | main | 1 | 1,172 | 1 |
| `Barbarian_Head` | actor | kennel | main | 1 | 1,033 | 1 |
| `kennel>BufferGeometry/MeshPhongMaterial` | prop | kennel | main | 2 | 1,012 | 2 |
| `Barbarian_Body` | actor | kennel | main | 1 | 1,004 | 1 |
| `planksDark` | building | kennel | main | 1 | 988 | 1 |
| `sky` | sky | shared | main | 1 | 960 | 1 |
| `Rogue_Head_Hooded` | actor | kennel | main | 1 | 773 | 1 |
| `planks` | building | kennel | main | 1 | 688 | 1 |
| `Barbarian_Hat` | actor | kennel | main | 1 | 654 | 1 |
| `Barbarian_ArmLeft` | actor | kennel | main | 1 | 594 | 1 |
| `Rogue_ArmLeft` | actor | kennel | main | 1 | 580 | 1 |
| `Rogue_ArmRight` | actor | kennel | main | 1 | 580 | 1 |
| `Barbarian_ArmRight` | actor | kennel | main | 1 | 534 | 1 |

### View 10 `citadel_throne`

| Mesh | Category | Owner | Pass | Calls | Triangles | Instances |
| --- | --- | --- | --- | --- | --- | --- |
| `Skeleton_Warrior_Body` | actor | citadel | main | 6 | 6,780 | 6 |
| `flat` | prop | citadel | main | 1 | 6,054 | 1 |
| `Skeleton_Warrior_LegLeft` | actor | citadel | main | 6 | 5,352 | 6 |
| `stoneDark` | building | citadel | main | 1 | 4,212 | 1 |
| `Skeleton_Warrior_LegRight` | actor | citadel | main | 6 | 4,200 | 6 |
| `Skeleton_Warrior_ArmLeft` | actor | citadel | main | 6 | 4,152 | 6 |
| `Skeleton_Warrior_ArmRight` | actor | citadel | main | 6 | 4,152 | 6 |
| `Skeleton_Warrior_Helmet` | actor | citadel | main | 5 | 4,150 | 5 |
| `Skeleton_Rogue_Body` | actor | citadel | main | 3 | 3,750 | 3 |
| `Skeleton_Warrior_Head` | actor | citadel | main | 6 | 2,364 | 6 |
| `Rogue_Body` | actor | citadel | main | 2 | 2,344 | 2 |
| `Skeleton_Rogue_LegLeft` | actor | citadel | main | 3 | 2,100 | 3 |
| `Skeleton_Rogue_LegRight` | actor | citadel | main | 3 | 2,100 | 3 |
| `Skeleton_Warrior_Cloak` | actor | citadel | main | 6 | 2,088 | 6 |
| `Skeleton_Rogue_ArmLeft` | actor | citadel | main | 3 | 2,076 | 3 |
| `Skeleton_Rogue_ArmRight` | actor | citadel | main | 3 | 2,076 | 3 |
| `Skeleton_Mage_Body` | actor | citadel | main | 2 | 1,980 | 2 |
| `Skeleton_Minion_Body` | actor | citadel | main | 1 | 1,768 | 1 |
| `Skeleton_Mage_ArmLeft` | actor | citadel | main | 2 | 1,496 | 2 |
| `Skeleton_Mage_ArmRight` | actor | citadel | main | 2 | 1,496 | 2 |

### View 11 `combat_stress`

| Mesh | Category | Owner | Pass | Calls | Triangles | Instances |
| --- | --- | --- | --- | --- | --- | --- |
| `leaf` | foliage | hunt | main | 9 | 122,150 | 9 |
| `hunt>BufferGeometry/MeshLambertMaterial` | foliage | hunt | main | 8 | 54,162 | 1,132 |
| `flat` | prop | hunt | main | 9 | 31,072 | 9 |
| `terrain` | terrain | hunt | main | 1 | 23,040 | 1 |
| `clutter` | prop | hunt | main | 1 | 18,576 | 1 |
| `Rogue_Body` | actor | hunt | main | 9 | 10,548 | 9 |
| `Rogue_ArmLeft` | actor | hunt | main | 9 | 5,220 | 9 |
| `Rogue_ArmRight` | actor | hunt | main | 9 | 5,220 | 9 |
| `metal` | prop | hunt | main | 1 | 5,164 | 1 |
| `hunt>BufferGeometry/MeshLambertMaterial` | actor | hunt | main | 2 | 4,764 | 2 |
| `Rogue_Head` | actor | hunt | main | 4 | 4,460 | 4 |
| `Wolf_1` | actor | hunt | main | 3 | 3,894 | 3 |
| `Rogue_Head_Hooded` | actor | hunt | main | 5 | 3,865 | 5 |
| `Rogue_LegLeft` | actor | hunt | main | 9 | 3,672 | 9 |
| `Rogue_LegRight` | actor | hunt | main | 9 | 3,672 | 9 |
| `Wolf_2` | actor | hunt | main | 3 | 1,890 | 3 |
| `hunt>BufferGeometry/MeshLambertMaterial` | prop | hunt | main | 6 | 1,628 | 6 |
| `Stag_Horns` | actor | hunt | main | 1 | 1,616 | 1 |
| `planksDark` | building | hunt | main | 1 | 1,016 | 1 |
| `stoneGrey` | building | hunt | main | 1 | 972 | 1 |

### View 12 `party_of_four`

| Mesh | Category | Owner | Pass | Calls | Triangles | Instances |
| --- | --- | --- | --- | --- | --- | --- |
| `overworld>BufferGeometry/MeshLambertMaterial` | foliage | over | main | 11 | 356,094 | 3,001 |
| `leaf` | foliage | over | main | 6 | 79,962 | 6 |
| `flat` | prop | over | main | 7 | 56,514 | 7 |
| `terrain` | terrain | over | main | 1 | 49,416 | 1 |
| `bark` | prop | over | main | 1 | 17,376 | 1 |
| `Rogue_Body` | actor | over | main | 11 | 12,892 | 11 |
| `far` | sky | over | main | 1 | 8,592 | 1 |
| `Wolf_1` | actor | over | main | 5 | 6,490 | 5 |
| `Rogue_ArmLeft` | actor | over | main | 11 | 6,380 | 11 |
| `Rogue_ArmRight` | actor | over | main | 11 | 6,380 | 11 |
| `Rogue_Head_Hooded` | actor | over | main | 7 | 5,411 | 7 |
| `stone` | building | over | main | 1 | 4,776 | 1 |
| `Rogue_LegLeft` | actor | over | main | 11 | 4,488 | 11 |
| `Rogue_LegRight` | actor | over | main | 11 | 4,488 | 11 |
| `Rogue_Head` | actor | over | main | 4 | 4,460 | 4 |
| `Wolf_2` | actor | over | main | 5 | 3,150 | 5 |
| `Barbarian_Head` | actor | over | main | 3 | 3,099 | 3 |
| `Barbarian_Body` | actor | over | main | 3 | 3,012 | 3 |
| `metal` | prop | over | main | 1 | 2,716 | 1 |
| `planks` | building | over | main | 1 | 1,988 | 1 |

## 5. Programs at a cold Hearthfen start (view 1) and the materials behind them

The key is an FNV-1a hash of `program.cacheKey`. "Materials" lists every material in the scene that holds the program, with how many, and the patch that built it. **Not every program is mapped**: 128 of the 167 programs across the three tiers have a material in the scene graph. The 39 without one are 10 `MeshDepthMaterial` programs (three.js builds these inside `WebGLShadowMap`), 26 post-pass shader programs (bloom, GTAO, output, grade), and one `MeshLambertMaterial` program per tier whose holder was not found.

### low: 33 programs

| Key | Shader | Uses | Materials |
| --- | --- | --- | --- |
| `036390d2` | MeshPhongMaterial | 2 | 17 × `MeshPhongMaterial` (no patch) |
| `0c3a797e` | MeshStandardMaterial (mage_texture) | 12 | 39 × `MeshStandardMaterial:barbarian_texture` (no patch)<br>12 × `MeshStandardMaterial:mage_texture` (no patch)<br>96 × `MeshStandardMaterial:rogue_texture` (no patch) |
| `0f0ffddf` | MeshLambertMaterial | 1 | 24 × `MeshLambertMaterial` (no patch) |
| `10f844e2` | MeshBasicMaterial | 1 | 2 × `MeshBasicMaterial` (no patch) |
| `15c6872b` | MeshLambertMaterial | 1 | 32 × `MeshLambertMaterial` key `windyBaked0.35+paint0.7` |
| `1a0bb9fd` | MeshLambertMaterial | 1 | 137 × `MeshLambertMaterial` key `windy0.12_0.05_0.6` |
| `2316a77c` | MeshPhongMaterial | 1 | 2 × `MeshPhongMaterial` (inline `onBeforeCompile`, no cache key of its own: vWPos, vWUv, uWTime, uWSun) |
| `245cf18d` | MeshLambertMaterial | 7 | 26 × `MeshLambertMaterial` (no patch) |
| `280f9cee` | MeshLambertMaterial | 12 | 25 × `MeshLambertMaterial` (inline `onBeforeCompile`, no cache key of its own: vPaintW) |
| `2e02e0fb` | MeshLambertMaterial | 27 | 43 × `MeshLambertMaterial` (no patch) |
| `31d2a0e8` | MeshStandardMaterial (Main_Light) | 7 | 1 × `MeshStandardMaterial:Eye_Black` (no patch)<br>1 × `MeshStandardMaterial:Eye_Lighter` (no patch)<br>1 × `MeshStandardMaterial:Eye_White` (no patch)<br>1 × `MeshStandardMaterial:Hooves` (no patch)<br>1 × `MeshStandardMaterial:Main` (no patch)<br>1 × `MeshStandardMaterial:Main_Dark` (no patch)<br>1 × `MeshStandardMaterial:Main_Light` (no patch) |
| `32242926` | MeshLambertMaterial | 3 | none in the scene graph (a pass or depth material) |
| `487d265e` | MeshBasicMaterial | 1 | 1 × `MeshBasicMaterial` (no patch) |
| `48b7bdc2` | MeshStandardMaterial | 1 | 8 × `MeshStandardMaterial` (no patch) |
| `5107e3e6` | MeshStandardMaterial (Main) | 20 | 5 × `MeshStandardMaterial:Eyes_Black` (no patch)<br>5 × `MeshStandardMaterial:Main` (no patch)<br>5 × `MeshStandardMaterial:Main_Light` (no patch)<br>5 × `MeshStandardMaterial:Nose` (no patch) |
| `52e7bae4` | ShaderMaterial | 1 | 1 × `ShaderMaterial` (no patch) |
| `567666b1` | MeshLambertMaterial | 8 | 8 × `MeshLambertMaterial` (no patch) |
| `573b581f` | MeshStandardMaterial (mage_texture) | 12 | 39 × `MeshStandardMaterial:barbarian_texture` (no patch)<br>12 × `MeshStandardMaterial:mage_texture` (no patch)<br>96 × `MeshStandardMaterial:rogue_texture` (no patch) |
| `68ad0acb` | MeshBasicMaterial | 1 | 1 × `MeshBasicMaterial` (no patch) |
| `73f50104` | MeshLambertMaterial | 1 | 13 × `MeshLambertMaterial` key `windy0.16_0.2_1.2+paint0.6` |
| `75fa1490` | MeshBasicMaterial | 1 | 1 × `MeshBasicMaterial` (no patch) |
| `79c2cb3c` | ShaderMaterial | 1 | 1 × `ShaderMaterial` (no patch) |
| `82729e8a` | MeshPhongMaterial | 12 | 30 × `MeshPhongMaterial` (no patch) |
| `9239ae2e` | MeshLambertMaterial | 1 | 24 × `MeshLambertMaterial` key `windy0.08_0.1_1+paint0.6` |
| `9d52aebc` | ShaderMaterial | 2 | 2 × `ShaderMaterial` (no patch) |
| `a137249e` | MeshLambertMaterial | 1 | 1 × `MeshLambertMaterial` (inline `onBeforeCompile`, no cache key of its own: vPaintW) |
| `cf83d684` | MeshLambertMaterial | 1 | 2 × `MeshLambertMaterial` (no patch) |
| `d7ffc0c5` | MeshLambertMaterial | 1 | 15 × `MeshLambertMaterial` (inline `onBeforeCompile`, no cache key of its own: uRim, uRimK, vViewPosition) |
| `e4efc96f` | ShaderMaterial | 1 | 1 × `ShaderMaterial` (no patch) |
| `e6dc7e3c` | ShaderMaterial | 1 | 1 × `ShaderMaterial` (no patch) |
| `e906cbd9` | MeshLambertMaterial | 1 | 1 × `MeshLambertMaterial` (no patch) |
| `ea643ab4` | MeshLambertMaterial | 2 | 26 × `MeshLambertMaterial` (inline `onBeforeCompile`, no cache key of its own: vPaintW) |
| `ea80e5cf` | MeshLambertMaterial | 24 | 1 × `MeshLambertMaterial` (no patch) |

Programs whose material key carries a number: **4**. With the numbers moved to uniforms they fall into **3** feature sets, so the count this predicts for PERF-04 is **32** (from 33).

### medium: 65 programs

| Key | Shader | Uses | Materials |
| --- | --- | --- | --- |
| `0a36385e` | MeshBasicMaterial | 1 | 1 × `MeshBasicMaterial` (no patch) |
| `0ab621ca` | ShaderMaterial | 1 | none in the scene graph (a pass or depth material) |
| `0c2cc21a` | MeshStandardMaterial | 1 | 8 × `MeshStandardMaterial` (no patch) |
| `0e39ebf3` | MeshDepthMaterial | 1 | none in the scene graph (a pass or depth material) |
| `0fb8fd52` | ShaderMaterial | 1 | none in the scene graph (a pass or depth material) |
| `10191cab` | ShaderMaterial | 1 | 1 × `ShaderMaterial` (no patch) |
| `15e0512d` | MeshBasicMaterial | 1 | 1 × `MeshBasicMaterial` (no patch) |
| `1d5e0e72` | ShaderMaterial | 1 | none in the scene graph (a pass or depth material) |
| `200355f5` | MeshStandardMaterial (rogue_texture) | 12 | 39 × `MeshStandardMaterial:barbarian_texture` (no patch)<br>12 × `MeshStandardMaterial:mage_texture` (no patch)<br>96 × `MeshStandardMaterial:rogue_texture` (no patch) |
| `24070062` | MeshPhongMaterial | 12 | 30 × `MeshPhongMaterial` (no patch) |
| `29f20cab` | ShaderMaterial | 2 | 2 × `ShaderMaterial` (no patch) |
| `42c4151f` | MeshLambertMaterial | 1 | 1 × `MeshLambertMaterial` (no patch) |
| `4b34c1bf` | MeshStandardMaterial (Main_Light) | 7 | 1 × `MeshStandardMaterial:Eye_Black` (no patch)<br>1 × `MeshStandardMaterial:Eye_Lighter` (no patch)<br>1 × `MeshStandardMaterial:Eye_White` (no patch)<br>1 × `MeshStandardMaterial:Hooves` (no patch)<br>1 × `MeshStandardMaterial:Main` (no patch)<br>1 × `MeshStandardMaterial:Main_Dark` (no patch)<br>1 × `MeshStandardMaterial:Main_Light` (no patch) |
| `4c0f4e0b` | RawShaderMaterial (OutputShader) | 1 | none in the scene graph (a pass or depth material) |
| `4d7333e8` | ShaderMaterial | 1 | 1 × `ShaderMaterial` (no patch) |
| `4f14995a` | MeshLambertMaterial | 12 | 25 × `MeshLambertMaterial` (inline `onBeforeCompile`, no cache key of its own: vPaintW) |
| `5472b49f` | MeshLambertMaterial | 27 | 43 × `MeshLambertMaterial` (no patch) |
| `62199304` | MeshLambertMaterial | 7 | 14 × `MeshLambertMaterial` (inline `onBeforeCompile`, no cache key of its own: vPaintW) |
| `664bff76` | MeshBasicMaterial | 1 | 2 × `MeshBasicMaterial` (no patch) |
| `6bebfc79` | MeshLambertMaterial | 1 | 2 × `MeshLambertMaterial` (no patch) |
| `6de17ac0` | MeshDepthMaterial | 1 | none in the scene graph (a pass or depth material) |
| `6e30095e` | MeshPhongMaterial | 2 | 17 × `MeshPhongMaterial` (no patch) |
| `6e4360ec` | ShaderMaterial | 1 | none in the scene graph (a pass or depth material) |
| `70bbc7cc` | MeshLambertMaterial | 2 | 26 × `MeshLambertMaterial` (inline `onBeforeCompile`, no cache key of its own: vPaintW) |
| `73650531` | MeshBasicMaterial | 1 | 1 × `MeshBasicMaterial` (no patch) |
| `75975a4c` | ShaderMaterial | 1 | 1 × `ShaderMaterial` (no patch) |
| `782cc063` | MeshLambertMaterial | 1 | 32 × `MeshLambertMaterial` key `windyBaked0.35+paint0.7` |
| `78e41ef8` | MeshLambertMaterial | 1 | 15 × `MeshLambertMaterial` (inline `onBeforeCompile`, no cache key of its own: uRim, uRimK, vViewPosition) |
| `7b2846c7` | MeshLambertMaterial | 1 | 24 × `MeshLambertMaterial` (no patch) |
| `7c867055` | ShaderMaterial (unspecified) | 1 | none in the scene graph (a pass or depth material) |
| `88b80f70` | MeshLambertMaterial | 3 | none in the scene graph (a pass or depth material) |
| `8a390545` | MeshLambertMaterial | 8 | 8 × `MeshLambertMaterial` (no patch) |
| `8b4d3494` | MeshLambertMaterial | 24 | 1 × `MeshLambertMaterial` (no patch) |
| `8d636fdf` | MeshDepthMaterial | 1 | none in the scene graph (a pass or depth material) |
| `8dc34679` | MeshStandardMaterial (Main) | 20 | 5 × `MeshStandardMaterial:Eyes_Black` (no patch)<br>5 × `MeshStandardMaterial:Main` (no patch)<br>5 × `MeshStandardMaterial:Main_Light` (no patch)<br>5 × `MeshStandardMaterial:Nose` (no patch) |
| `8fa2af62` | MeshBasicMaterial | 1 | 1 × `MeshBasicMaterial` (no patch) |
| `9004fd75` | ShaderMaterial | 2 | 2 × `ShaderMaterial` (no patch) |
| `914ec588` | MeshPhongMaterial | 1 | 2 × `MeshPhongMaterial` (inline `onBeforeCompile`, no cache key of its own: vWPos, vWUv, uWTime, uWSun) |
| `9ac48c15` | MeshLambertMaterial | 7 | 26 × `MeshLambertMaterial` (no patch) |
| `a1674910` | ShaderMaterial | 1 | none in the scene graph (a pass or depth material) |
| `a8ea934c` | MeshPhongMaterial | 1 | 2 × `MeshPhongMaterial` (inline `onBeforeCompile`, no cache key of its own: vWPos, vWUv, uWTime, uWSun) |
| `a9ba38e0` | MeshLambertMaterial | 1 | 24 × `MeshLambertMaterial` key `windy0.08_0.1_1+paint0.6` |
| `ac230603` | ShaderMaterial | 1 | none in the scene graph (a pass or depth material) |
| `b0227f2b` | ShaderMaterial | 1 | 1 × `ShaderMaterial` (no patch) |
| `b09161f9` | MeshDepthMaterial | 1 | none in the scene graph (a pass or depth material) |
| `b1074d1a` | MeshPhongMaterial | 1 | 2 × `MeshPhongMaterial` (no patch) |
| `bc03da9e` | MeshDepthMaterial | 1 | none in the scene graph (a pass or depth material) |
| `bd841786` | MeshLambertMaterial | 2 | 26 × `MeshLambertMaterial` (inline `onBeforeCompile`, no cache key of its own: vPaintW) |
| `c81d0a6e` | MeshLambertMaterial | 1 | 13 × `MeshLambertMaterial` key `windy0.16_0.2_1.2+paint0.6` |
| `ca3ed852` | ShaderMaterial | 1 | none in the scene graph (a pass or depth material) |
| `d2d9151a` | MeshBasicMaterial | 1 | 2 × `MeshBasicMaterial` (no patch) |
| `d98eccf5` | ShaderMaterial | 1 | 1 × `ShaderMaterial` (no patch) |
| `da26df64` | MeshLambertMaterial | 1 | 1 × `MeshLambertMaterial` (inline `onBeforeCompile`, no cache key of its own: vPaintW) |
| `e0c1547e` | MeshLambertMaterial | 1 | 2 × `MeshLambertMaterial` (no patch) |
| `e1c138d7` | MeshLambertMaterial | 1 | 137 × `MeshLambertMaterial` key `windy0.12_0.05_0.6` |
| `e365cdc0` | MeshStandardMaterial (rogue_texture) | 12 | 39 × `MeshStandardMaterial:barbarian_texture` (no patch)<br>12 × `MeshStandardMaterial:mage_texture` (no patch)<br>96 × `MeshStandardMaterial:rogue_texture` (no patch) |
| `e5e70712` | MeshLambertMaterial | 1 | 1 × `MeshLambertMaterial` (inline `onBeforeCompile`, no cache key of its own: vPaintW) |
| `e911d34a` | MeshLambertMaterial | 1 | 24 × `MeshLambertMaterial` key `windy0.08_0.1_1+paint0.6` |
| `ead9e536` | ShaderMaterial | 1 | 1 × `ShaderMaterial` (no patch) |
| `ebe0c1ab` | MeshBasicMaterial | 1 | 1 × `MeshBasicMaterial` (no patch) |
| `efc4c07d` | MeshLambertMaterial | 1 | 32 × `MeshLambertMaterial` key `windyBaked0.35+paint0.7` |
| `f2b5764c` | ShaderMaterial | 1 | none in the scene graph (a pass or depth material) |
| `f79db2ce` | ShaderMaterial | 1 | none in the scene graph (a pass or depth material) |
| `f8724d81` | MeshLambertMaterial | 1 | 1 × `MeshLambertMaterial` (no patch) |
| `fb45c359` | MeshLambertMaterial | 1 | 137 × `MeshLambertMaterial` key `windy0.12_0.05_0.6` |

Programs whose material key carries a number: **7**. With the numbers moved to uniforms they fall into **3** feature sets, so the count this predicts for PERF-04 is **61** (from 65).

### high: 69 programs

| Key | Shader | Uses | Materials |
| --- | --- | --- | --- |
| `0a36385e` | MeshBasicMaterial | 1 | 1 × `MeshBasicMaterial` (no patch) |
| `0ab621ca` | ShaderMaterial | 1 | none in the scene graph (a pass or depth material) |
| `0c2cc21a` | MeshStandardMaterial | 1 | 8 × `MeshStandardMaterial` (no patch) |
| `0c93e3ab` | ShaderMaterial | 1 | none in the scene graph (a pass or depth material) |
| `0e39ebf3` | MeshDepthMaterial | 1 | none in the scene graph (a pass or depth material) |
| `10191cab` | ShaderMaterial | 1 | 1 × `ShaderMaterial` (no patch) |
| `15e0512d` | MeshBasicMaterial | 1 | 1 × `MeshBasicMaterial` (no patch) |
| `1d5e0e72` | ShaderMaterial | 1 | none in the scene graph (a pass or depth material) |
| `200355f5` | MeshStandardMaterial (mage_texture) | 12 | 39 × `MeshStandardMaterial:barbarian_texture` (no patch)<br>12 × `MeshStandardMaterial:mage_texture` (no patch)<br>96 × `MeshStandardMaterial:rogue_texture` (no patch) |
| `24070062` | MeshPhongMaterial | 12 | 30 × `MeshPhongMaterial` (no patch) |
| `29f20cab` | ShaderMaterial | 2 | 2 × `ShaderMaterial` (no patch) |
| `350ddd31` | ShaderMaterial | 1 | none in the scene graph (a pass or depth material) |
| `35737e45` | ShaderMaterial | 1 | none in the scene graph (a pass or depth material) |
| `42c4151f` | MeshLambertMaterial | 1 | 1 × `MeshLambertMaterial` (no patch) |
| `4b34c1bf` | MeshStandardMaterial (Main_Light) | 7 | 1 × `MeshStandardMaterial:Eye_Black` (no patch)<br>1 × `MeshStandardMaterial:Eye_Lighter` (no patch)<br>1 × `MeshStandardMaterial:Eye_White` (no patch)<br>1 × `MeshStandardMaterial:Hooves` (no patch)<br>1 × `MeshStandardMaterial:Main` (no patch)<br>1 × `MeshStandardMaterial:Main_Dark` (no patch)<br>1 × `MeshStandardMaterial:Main_Light` (no patch) |
| `4d7333e8` | ShaderMaterial | 1 | 1 × `ShaderMaterial` (no patch) |
| `4f14995a` | MeshLambertMaterial | 12 | 25 × `MeshLambertMaterial` (inline `onBeforeCompile`, no cache key of its own: vPaintW) |
| `5472b49f` | MeshLambertMaterial | 27 | 43 × `MeshLambertMaterial` (no patch) |
| `58e0fe6a` | ShaderMaterial | 1 | none in the scene graph (a pass or depth material) |
| `62199304` | MeshLambertMaterial | 7 | 14 × `MeshLambertMaterial` (inline `onBeforeCompile`, no cache key of its own: vPaintW) |
| `664bff76` | MeshBasicMaterial | 1 | 2 × `MeshBasicMaterial` (no patch) |
| `6af687bc` | ShaderMaterial | 1 | none in the scene graph (a pass or depth material) |
| `6b2926f1` | RawShaderMaterial (OutputShader) | 1 | none in the scene graph (a pass or depth material) |
| `6bebfc79` | MeshLambertMaterial | 1 | 2 × `MeshLambertMaterial` (no patch) |
| `6de17ac0` | MeshDepthMaterial | 1 | none in the scene graph (a pass or depth material) |
| `6e30095e` | MeshPhongMaterial | 2 | 17 × `MeshPhongMaterial` (no patch) |
| `70bbc7cc` | MeshLambertMaterial | 2 | 26 × `MeshLambertMaterial` (inline `onBeforeCompile`, no cache key of its own: vPaintW) |
| `73650531` | MeshBasicMaterial | 1 | 1 × `MeshBasicMaterial` (no patch) |
| `75975a4c` | ShaderMaterial | 1 | 1 × `ShaderMaterial` (no patch) |
| `782cc063` | MeshLambertMaterial | 1 | 32 × `MeshLambertMaterial` key `windyBaked0.35+paint0.7` |
| `78e41ef8` | MeshLambertMaterial | 1 | 15 × `MeshLambertMaterial` (inline `onBeforeCompile`, no cache key of its own: uRim, uRimK, vViewPosition) |
| `7b2846c7` | MeshLambertMaterial | 1 | 24 × `MeshLambertMaterial` (no patch) |
| `88b80f70` | MeshLambertMaterial | 3 | none in the scene graph (a pass or depth material) |
| `8a390545` | MeshLambertMaterial | 8 | 8 × `MeshLambertMaterial` (no patch) |
| `8b4d3494` | MeshLambertMaterial | 24 | 1 × `MeshLambertMaterial` (no patch) |
| `8d636fdf` | MeshDepthMaterial | 1 | none in the scene graph (a pass or depth material) |
| `8dc34679` | MeshStandardMaterial (Main) | 20 | 5 × `MeshStandardMaterial:Eyes_Black` (no patch)<br>5 × `MeshStandardMaterial:Main` (no patch)<br>5 × `MeshStandardMaterial:Main_Light` (no patch)<br>5 × `MeshStandardMaterial:Nose` (no patch) |
| `8fa2af62` | MeshBasicMaterial | 1 | 1 × `MeshBasicMaterial` (no patch) |
| `9004fd75` | ShaderMaterial | 2 | 2 × `ShaderMaterial` (no patch) |
| `914ec588` | MeshPhongMaterial | 1 | 2 × `MeshPhongMaterial` (inline `onBeforeCompile`, no cache key of its own: vWPos, vWUv, uWTime, uWSun) |
| `9ac48c15` | MeshLambertMaterial | 7 | 26 × `MeshLambertMaterial` (no patch) |
| `a7bc9137` | ShaderMaterial | 1 | none in the scene graph (a pass or depth material) |
| `a8ea934c` | MeshPhongMaterial | 1 | 2 × `MeshPhongMaterial` (inline `onBeforeCompile`, no cache key of its own: vWPos, vWUv, uWTime, uWSun) |
| `a9ba38e0` | MeshLambertMaterial | 1 | 24 × `MeshLambertMaterial` key `windy0.08_0.1_1+paint0.6` |
| `b0227f2b` | ShaderMaterial | 1 | 1 × `ShaderMaterial` (no patch) |
| `b09161f9` | MeshDepthMaterial | 1 | none in the scene graph (a pass or depth material) |
| `b1074d1a` | MeshPhongMaterial | 1 | 2 × `MeshPhongMaterial` (no patch) |
| `bc03da9e` | MeshDepthMaterial | 1 | none in the scene graph (a pass or depth material) |
| `bccf50c8` | ShaderMaterial | 1 | none in the scene graph (a pass or depth material) |
| `bd841786` | MeshLambertMaterial | 2 | 26 × `MeshLambertMaterial` (inline `onBeforeCompile`, no cache key of its own: vPaintW) |
| `c81d0a6e` | MeshLambertMaterial | 1 | 13 × `MeshLambertMaterial` key `windy0.16_0.2_1.2+paint0.6` |
| `ccce558b` | ShaderMaterial | 1 | none in the scene graph (a pass or depth material) |
| `d2d9151a` | MeshBasicMaterial | 1 | 2 × `MeshBasicMaterial` (no patch) |
| `d98eccf5` | ShaderMaterial | 1 | 1 × `ShaderMaterial` (no patch) |
| `da26df64` | MeshLambertMaterial | 1 | 1 × `MeshLambertMaterial` (inline `onBeforeCompile`, no cache key of its own: vPaintW) |
| `db072f8e` | ShaderMaterial | 1 | none in the scene graph (a pass or depth material) |
| `e0c1547e` | MeshLambertMaterial | 1 | 2 × `MeshLambertMaterial` (no patch) |
| `e1c138d7` | MeshLambertMaterial | 1 | 137 × `MeshLambertMaterial` key `windy0.12_0.05_0.6` |
| `e365cdc0` | MeshStandardMaterial (mage_texture) | 12 | 39 × `MeshStandardMaterial:barbarian_texture` (no patch)<br>12 × `MeshStandardMaterial:mage_texture` (no patch)<br>96 × `MeshStandardMaterial:rogue_texture` (no patch) |
| `e5e70712` | MeshLambertMaterial | 1 | 1 × `MeshLambertMaterial` (inline `onBeforeCompile`, no cache key of its own: vPaintW) |
| `e911d34a` | MeshLambertMaterial | 1 | 24 × `MeshLambertMaterial` key `windy0.08_0.1_1+paint0.6` |
| `ead9e536` | ShaderMaterial | 1 | 1 × `ShaderMaterial` (no patch) |
| `ebe0c1ab` | MeshBasicMaterial | 1 | 1 × `MeshBasicMaterial` (no patch) |
| `ece53be1` | ShaderMaterial | 1 | none in the scene graph (a pass or depth material) |
| `efc4c07d` | MeshLambertMaterial | 1 | 32 × `MeshLambertMaterial` key `windyBaked0.35+paint0.7` |
| `f8724d81` | MeshLambertMaterial | 1 | 1 × `MeshLambertMaterial` (no patch) |
| `fb45c359` | MeshLambertMaterial | 1 | 137 × `MeshLambertMaterial` key `windy0.12_0.05_0.6` |
| `fd64fec4` | ShaderMaterial (unspecified) | 1 | none in the scene graph (a pass or depth material) |
| `fdddf1d8` | ShaderMaterial | 1 | none in the scene graph (a pass or depth material) |

Programs whose material key carries a number: **7**. With the numbers moved to uniforms they fall into **3** feature sets, so the count this predicts for PERF-04 is **65** (from 69).

## 6. What this means for the Stage 2 cards

Each figure is the measured size of the cost the card attacks: the most the card can remove. None is a forecast of what it will remove.

### P0-12 (cull off-screen actors)

Actor draws by view, main pass and shadow pass together. With `frustumCulled` off, every one is submitted whether or not it is on screen.

| # | View | low actor calls / tris (share of calls) | medium actor calls / tris (share of calls) | high actor calls / tris (share of calls) |
| --- | --- | --- | --- | --- |
| 1 | `hearthfen_square` | 115 / 64,154 (71.4%) | 233 / 128,400 (69.3%) | 233 / 128,400 (66.2%) |
| 2 | `forest_edge` | 166 / 90,937 (73.5%) | 344 / 182,154 (71.5%) | 346 / 182,234 (68.5%) |
| 3 | `harrenvale` | 147 / 90,907 (66.5%) | 300 / 182,018 (73.5%) | 306 / 182,426 (70.3%) |
| 4 | `mire` | 88 / 55,411 (54.3%) | 175 / 111,038 (64.1%) | 182 / 111,802 (62.8%) |
| 5 | `keep` | 133 / 73,081 (86.4%) | 269 / 146,522 (89.4%) | 271 / 146,762 (89.4%) |
| 6 | `waste` | 212 / 116,956 (79.7%) | 365 / 203,768 (84.7%) | 366 / 203,800 (83.4%) |
| 7 | `kingsroad_open` | 118 / 64,246 (50.6%) | 235 / 128,464 (57.6%) | 236 / 128,492 (54.6%) |
| 8 | `nursery_arena` | 48 / 30,087 (70.6%) | 98 / 60,262 (70.5%) | 100 / 60,350 (65.8%) |
| 9 | `kennel_runs` | 47 / 24,390 (70.1%) | 95 / 48,964 (76.0%) | 95 / 48,964 (73.1%) |
| 10 | `citadel_throne` | 171 / 79,521 (95.0%) | 293 / 143,138 (96.7%) | 295 / 143,378 (96.4%) |
| 11 | `combat_stress` | 86 / 51,998 (53.8%) | 177 / 104,460 (58.0%) | 179 / 104,544 (57.4%) |
| 12 | `party_of_four` | 136 / 76,169 (74.7%) | 275 / 152,430 (72.8%) | 275 / 152,430 (69.6%) |

### PERF-04 (numbers out of cache keys)

| Tier | Programs at view 1 | With a number in the key | Feature sets | Predicted after PERF-04 |
| --- | --- | --- | --- | --- |
| low | 33 | 4 | 3 | 32 |
| medium | 65 | 7 | 3 | 61 |
| high | 69 | 7 | 3 | 65 |

### G-13 (static batching of buildings and props)

Building and prop draws by view at low, main pass. Merging per material per chunk can remove at most these calls less one per material and chunk.

| # | View | Building calls | Prop calls | Together | Share of main calls |
| --- | --- | --- | --- | --- | --- |
| 1 | `hearthfen_square` | 7 | 14 | 21 | 13.0% |
| 2 | `forest_edge` | 6 | 27 | 33 | 14.6% |
| 3 | `harrenvale` | 9 | 46 | 55 | 24.9% |
| 4 | `mire` | 7 | 38 | 45 | 27.8% |
| 5 | `keep` | 6 | 8 | 14 | 9.1% |
| 6 | `waste` | 3 | 35 | 38 | 14.3% |
| 7 | `kingsroad_open` | 9 | 76 | 85 | 36.5% |
| 8 | `nursery_arena` | 3 | 13 | 16 | 23.5% |
| 9 | `kennel_runs` | 6 | 9 | 15 | 22.4% |
| 10 | `citadel_throne` | 2 | 2 | 4 | 2.2% |
| 11 | `combat_stress` | 7 | 42 | 49 | 30.6% |
| 12 | `party_of_four` | 7 | 14 | 21 | 11.5% |

### G-12a (foliage LOD)

Foliage triangles by view at low, main pass. A chunk at LOD1 keeps 35% of its triangles, so the last column is the floor if every foliage chunk in view were at LOD1; the real figure depends on how many chunks sit inside the switch distance.

| # | View | Foliage triangles | Share of main triangles | Main triangles if all foliage were at 35% |
| --- | --- | --- | --- | --- |
| 1 | `hearthfen_square` | 436,056 | 67.5% | 362,628 |
| 2 | `forest_edge` | 462,535 | 61.3% | 454,258 |
| 3 | `harrenvale` | 126,464 | 31.1% | 325,029 |
| 4 | `mire` | 93,932 | 42.5% | 160,095 |
| 5 | `keep` | 0 | 0.0% | 111,021 |
| 6 | `waste` | 80,892 | 24.0% | 284,250 |
| 7 | `kingsroad_open` | 502,070 | 65.9% | 435,353 |
| 8 | `nursery_arena` | 0 | 0.0% | 34,507 |
| 9 | `kennel_runs` | 0 | 0.0% | 72,914 |
| 10 | `citadel_throne` | 0 | 0.0% | 91,611 |
| 11 | `combat_stress` | 176,312 | 56.4% | 198,275 |
| 12 | `party_of_four` | 436,056 | 66.3% | 374,643 |
