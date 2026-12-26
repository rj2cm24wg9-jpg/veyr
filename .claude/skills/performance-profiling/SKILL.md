---
name: performance-profiling
description: Use when the rendering cost, load time or size of the web game has to be measured, for example to compare a scene with the Godot one, or when its performance gate fails. For the Godot game see the skill godot and ARCHITECTURE.md (frame budget, Perf).
---

# Performance profiling

`Docs/perf/README.md` is the only definition of how the game is measured. The parts that bite:

- **Budget on Low: at most 120 draw calls and 250k triangles** per benchmark view.
- **A headless run measures counts, never speed.** Cloud containers render with SwiftShader (software).
  Draw calls, triangles, programs, textures, geometries and heap trend are valid; fps and frame time are
  not, even where a script prints them. Label such numbers HEADLESS. Frame time needs a real GPU or phone.
- Report the measured delta of your change, both directions, even when it is unflattering.

## 1. Counts for a view (the benchmark)

```sh
cd web && npm run build && npx vite preview --host 127.0.0.1 --port 4173 --strictPort &
node scripts/bench.mjs --run cold --tier low --views 1-6 --viewport 1280x720 --out /tmp/bench-after
node scripts/bench.mjs --run disposal --tier low --out /tmp/bench-leak       # zone changes must not grow memory
```

Before and after: build the base commit into another folder, serve it on port 4174, run the same command
with `--url http://127.0.0.1:4174/ --out /tmp/bench-before`, then compare the two JSON files view by view.
`--check other.json` makes the bench compare against an earlier run itself. Needs about 1.5 GB of free
memory; if Chromium's page crashes while loading, wait for other test runs to finish rather than retrying
in a loop.

## 2. A quick reading while playing

In the console, or `page.evaluate` in a script, or the `playwright` / `chrome-devtools` MCP servers:

```js
__veyr.perf()   // { calls, tris, geos, tex, progs, fps }
```

Trust `geos`, `tex` and `progs` (running totals). Do not quote `calls` or `tris` from here: they describe
only the last render pass of the frame (a tested read in play returned 1 call), and the bench is what
counts a whole frame. Walk somewhere, read it, change zone and come back, read it again: `geos` and `tex`
climbing on every round trip is a leak (something created and not disposed).

## 3. Where the time goes (needs a real GPU: a developer's own machine)

Use the `chrome-devtools` MCP server against `npm run dev`:

1. `new_page` with `http://localhost:5173/`, enter the world.
2. `performance_start_trace`, play for ten seconds, `performance_stop_trace`.
3. Read the insights: long tasks point at JavaScript in the frame loop; a busy GPU process points at
   overdraw, shadow maps or post-processing.

In a cloud container the same trace still finds long JavaScript tasks and slow network requests, but its
frame numbers describe SwiftShader, not the game.

## 4. Download size

```sh
cd web && npm run build && npm run check:bundle      # the Game chunk must stay under 900 kB minified
```

A new dependency or a large inline table is the usual cause of a failure. Load big data lazily with
`import()` instead of raising the limit.

## What usually fixes it

| Symptom | Likely cause | Fix |
| --- | --- | --- |
| Draw calls up | A material or mesh per copy | Share the material; `InstancedMesh`; merge static parts (`engine/partmerge.ts`) |
| Triangles up | No LOD, model over its class limit | Add `_lod1`/`_lod2`/`_impostor` through the asset pipeline |
| `progs` up | A new material variant per object | Reuse one material; avoid per-object `defines` |
| `tex` or `geos` climb on zone change | Not disposed | `engine/dispose.ts`, `engine/refcount.ts` |
| Long task every frame | Allocation or a full scene walk in the loop | Reuse scratch objects; cache the list |
| Slow first load | Uncompressed textures, eager imports | KTX2 through the pipeline; `import()` |

## Before you say it is faster

Give the two numbers, the command that produced them, the view and tier, and the label (HEADLESS or
DESKTOP). "Should be faster" is not a result.
