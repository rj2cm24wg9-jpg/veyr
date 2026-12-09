# Evidence, 29 November 2026 (HEADLESS)

Local production build of `main` @ `10afe53`, served by `vite preview`, captured with Playwright + Google Chrome (SwiftShader, 2 CPU cores).
**Layout and shading evidence only — never performance evidence.**

| Prefix | Tier | Viewport | Scenes |
| --- | --- | --- | --- |
| `low1280-` | Low | 1280×720 | 00–23 + 4 bosses × (intro, fight) |
| `low390-` | Low | 390×844 | 00, 00b, 01, 06, 13, 21 |
| `low844-` | Low | 844×390 | same |
| `med1920-` | Medium | 1920×1080 | same |

`*-stats.json`: `__veyr.perf()` after settle. Low counts are valid (single pass); Medium calls/triangles are not (V5 finding), Medium program counts are.
`tools/`: the capture script (`capture.mjs`, uses `web/scripts/lib/harness.mjs`) and a Playwright shim that points at a system Chrome. Run from a checkout with `vite preview` on port 4173: `node capture.mjs --quality low --w 1280 --h 720 --out <dir> [--set phone]`. Paths inside the scripts point at the audit machine's worktree (`/tmp/vm_main`) and must be adjusted.
