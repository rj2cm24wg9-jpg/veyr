# Low-tier route performance

Base: `0dc5edd55ba663520d0974d11dbf07e976c2bb55`. Use B3's Q05 Hearthfen camera and benchmark method. Compare the Low renderer on main, V10 farming (`f155e35`) and W02 excavation (`456c862`), keeping unmerged gameplay off this branch. Capture matched desktop and touch-portrait evidence before and after the renderer change.

Low budget: 120 draws and 250,000 triangles. Headless SwiftShader evidence measures render counts, not device frame time or frame rate.

## Renderer change

Only for a Low-initialized Overworld, use 32 m forest and ground-clutter batches instead of 64 m batches. This gives frustum culling smaller bounds. Reuse the existing cheaper ground-clutter geometry at a 48 m chunk-centre distance (was 70 m). The cheaper geometry retains the rocks, logs and stumps and omits distant decorative mushrooms and flowers. Tree placements, terrain, collision, harvestables and authored props are unchanged. No other zone's batch settings or post settings changed.

As with existing build-time Low geometry, reload after switching presets to rebuild the world. At this revision the game exposes Low, Medium and High; Ultra is a documented optional target, not a live preset.

## Reproduce

Run each revision in Vite dev mode (the farm fixture uses the dev-only solo save hook). Do not serve two worktrees from one dependency cache. Before: unmodified main, V10 and W02. After: this branch for main; apply only the renderer diff (`engine/lowTier.ts` and `world/overworld.ts`) to detached V10 and W02 worktrees.

```sh
# From web/
node scripts/bench/lowtier-routes.mjs --url http://127.0.0.1:4173/ \
  --route main --device desktop --tier low --out /path/to/raw
```

Repeat for `farm` and `w02`, and for `--device mobile` (390×844, touch, DPR 1; desktop is 1280×720). The runner reuses the Q05/BENCH harness, whole-frame pass counters, Hearthfen square landmark and 8 m camera boom. It takes static samples at the BENCH-01 square facing, not a new copy of the Q05 moving traversal. It uses fixed stepping for the feature routes: a solo save fixture followed by normal simulation to ripeness for V10, and real excavation interactions at the rim for W02. The pick is test-equipped. The average of eight explicit frame-step round trips includes renderer submission, JS, browser scheduling and Playwright overhead; it is not GPU time, an FPS estimate or evidence of a speedup. Counts are the primary signal.

## HEADLESS SwiftShader results

Each cell is whole-frame draws / triangles / mean step round-trip milliseconds. Fixed route state and camera are paired; transient HUD and effects can differ, and some runs overlapped, so the timing diagnostic is not a controlled comparison.

| View | Desktop before → after | Touch portrait before → after |
| --- | --- | --- |
| Main Hearthfen square | 94 / 282,433 / 33.0 → 105 / 255,787 / 35.5 | 76 / 248,594 / 38.9 → 78 / 213,168 / 33.2 |
| V10 empty site | 67 / 257,736 / 33.5 → 68 / 223,874 / 47.7 | 62 / 234,572 / 36.1 → 59 / 183,298 / 34.1 |
| V10 ripe plot and campfire | 70 / 258,780 / 36.6 → 71 / 224,918 / 44.1 | 65 / 235,616 / 44.3 → 62 / 184,342 / 43.9 |
| W02 untouched rim | 243 / 378,965 / 63.4 → 260 / 328,256 / 37.2 | 141 / 312,984 / 38.6 → 144 / 247,522 / 35.3 |
| W02 after five strikes | 244 / 379,043 / 33.0 → 260 / 328,166 / 37.7 | 139 / 304,832 / 44.0 → 143 / 243,291 / 32.0 |

The ten Low views saved 26.6k–65.5k triangles each. Smaller batches sometimes cost extra draws. Main desktop remains over the triangle budget; W02 desktop remains over both budgets, and W02 touch portrait remains over the draw budget. V10 and main touch portrait are under both. Medium touch Hearthfen matched exactly at 355 draws and 1,115,365 triangles. Both desktop and touch portrait checks reported zero console errors; the inspected pairs show intact village landmarks, ripe wheat and campfire, and the cut, pick and step geometry. Raw captures and side-by-side screenshots: `/home/ubuntu/evidence/lowtier/`. No physical-device timing or live signed-in sync was measured.
