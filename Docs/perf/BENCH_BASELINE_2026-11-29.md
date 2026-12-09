# Benchmark baseline — 29 November 2026 (`eb6ca56`)

**What this is.** Renderer counts (draw calls, triangles, geometries, textures, shader programs) for six fixed views. They were measured with headless Chrome using SwiftShader (software WebGL) against `vite preview` of `eb6ca56`.

**V5 review of this baseline** (method: `README.md` in this folder).

1. All views ran in **one session in sequence**, so this is a *traversal* run. Draw calls and triangles per view are valid. Textures and programs for views 2–6 include earlier zones and are not cold figures.
2. The **Medium** table is **suspect**. It matches Low exactly, although Medium enables shadows, MSAA and post. The hook reads `renderer.info` after a multi-pass frame with `autoReset` on, so which pass it reports is unknown. Do not quote its calls and triangles until BENCH-01's per-pass method re-measures them. The **programs** column is likely valid: `info.programs` is a list of compiled programs and is not reset per render. Its cause still needs attribution, because shadows, post and MSAA all add variants.
3. Label: **HEADLESS**. No frame time here is evidence.

**What this is not.** It is not a frame-time measurement. The fps column is SwiftShader throughput on a cloud CPU and is recorded only so nobody mistakes it for device performance. **No conclusion about phone or desktop frame rate may be drawn from this file.** Real-device frame times come from P0-09 (blocked on D6).

## How it was run

The script is `bench-reference-2026-11-29.mjs` in this folder. It is a session script, not wired into the repository. BENCH-01 turns it into `web/scripts/bench.mjs`.

**Settings:**

- Chrome `--use-angle=swiftshader`, `deviceScaleFactor` 1.
- Google Fonts requests blocked: they hang headless loads, and P0-05 removes them.
- `localStorage`: `veyrmarch.quality` = tier, muted, `realm` = off (solo, PGlite).
- New solo character; `__veyr.god(true)`.

**Each view:**

1. `setHour(h)`
2. `loadZone(z)`
3. `teleport(x, z)`
4. `face(yaw)`
5. Wait 10 rendered frames.
6. `__veyr.perf()`

Views run in one session, in the order below. Zones are therefore loaded cumulatively, which is why textures and programs climb (see the finding below).

| View | Zone | Position (zone-local x, z) | Yaw | Hour |
| --- | --- | --- | --- | --- |
| hearthfen_square | over | 1.5, −16 | 3.3 | 10 |
| forest_edge | over | −4, 72 | 0.1 | 13 |
| harrenvale | kingdom | 0, 0 | 0.5 | 15 |
| mire | mire | 0, 0 | 0.4 | 14 |
| keep | keep | 0, 40 | 0 | 12 |
| waste | waste | 0, 0 | 0.3 | 13 |

## Results

### Low, 1280×720

| View | Calls | Triangles | Geometries | Textures | Programs |
| --- | ---: | ---: | ---: | ---: | ---: |
| hearthfen_square | 254 | 779,425 | 298 | 292 | 36 |
| forest_edge | 233 | 759,253 | 308 | 347 | 36 |
| harrenvale | 221 | 407,231 | 420 | 464 | 38 |
| mire | 164 | 221,511 | 502 | 529 | 43 |
| keep | 146 | 108,877 | 554 | 611 | 46 |
| waste | 253 | 335,456 | 623 | 768 | 54 |

### Low, 844×390 (phone landscape)

| View | Calls | Triangles | Geometries | Textures | Programs |
| --- | ---: | ---: | ---: | ---: | ---: |
| hearthfen_square | 261 | 787,581 | 304 | 292 | 37 |
| forest_edge | 241 | 798,693 | 319 | 347 | 37 |
| harrenvale | 226 | 430,005 | 435 | 464 | 39 |
| mire | 167 | 232,149 | 522 | 529 | 44 |
| keep | 157 | 111,453 | 584 | 630 | 47 |
| waste | 274 | 336,792 | 659 | 785 | 54 |

The phone-landscape view is slightly *higher* than desktop. The wider-relative field of view brings more objects into the frustum.

### Medium, 1280×720

| View | Calls | Triangles | Geometries | Textures | Programs |
| --- | ---: | ---: | ---: | ---: | ---: |
| hearthfen_square | 254 | 779,425 | 310 | 310 | **108** |
| forest_edge | 226 | 754,906 | 314 | 365 | 108 |
| harrenvale | 221 | 407,231 | 427 | 482 | 111 |
| mire | 164 | 221,511 | 509 | 547 | 116 |
| keep | 146 | 108,873 | 561 | 629 | 119 |
| waste | 267 | 336,544 | 639 | 803 | 127 |

### Not measured

The following were not completed. They are **not** estimated here:

- **High, 1280×720.** The run was started but had produced no view within this session; SwiftShader is too slow at that tier.
- **Medium and High at 844×390.**
- **All tiers at 390×844 and 1920×1080.**

BENCH-01 must produce all twelve tier × viewport tables on a GPU runner, or on the developer's machine, before any graphics task claims a saving.

## Findings

1. **The V3 conflict is resolved.** The "119 calls / 303k triangles" figure in earlier documents was the cold-open Kingsroad view. The "254 / 779k" figure is Hearthfen square at Low. Both are real, but they describe different scenes. From now on, only the named views in this file are quoted.
2. **Hearthfen square is 2.1× over the Low call budget and 3.1× over the triangle budget.** The budgets are 120 calls and 250k triangles (graphics spec §4.3). Medium has the same geometry as Low, so the tiers differ in shading only.
3. **Medium triples the shader-program count (36 → 108)** while geometry is unchanged. Program compilation is a common cause of first-visit hitches on mobile GPUs. This needs attribution in BENCH-02, and G-02 (material unification) should be measured against it.
4. **Textures and programs only ever grow.**
   - Textures rise from 292 to 768–803 and programs from 36 to 54 (Low) or 108 to 127 (Medium) across six zone loads.
   - The repository has no zone-unload path.
   - New task **PERF-03** (zone resource lifecycle). Its device acceptance is a 30-minute zone-hopping run without a crash.
5. **Draw calls and triangles do not depend on resolution.** On phones, therefore, pixel cost is set by the render scale and post-processing rather than by these counts. Pixel cost needs device frame times (P0-09) and cannot be inferred from this file.
