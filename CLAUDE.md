# Veyrmarch: instructions for Claude sessions

Veyrmarch is a browser action RPG. The shipping game is `web/` (Vite 6, React 19 for menus and HUD,
three 0.186 for the world, TypeScript, Supabase for the online realm). `sim/`, `Assets/` and
`ProjectSettings/` are the C# rules simulation and Unity compile checks. Longer references:
`ARCHITECTURE.md`, `TOOLCHAIN.md` (every tool, with what was actually tested), `Docs/perf/README.md`,
`Docs/art/ASSET_GATE.md`.

**Priorities, in order:** visual quality, 3D asset creation, gameplay depth, performance. Tooling exists
to serve those; do not spend a session on tooling unless asked.

## Everyday commands (from `web/`)

```sh
npm ci                                   # once
npx tsc --noEmit -p . && npm test        # types and unit tests: run before every push
npm run seed && git status --short       # regenerates server/seed.sql; must leave no diff
npm run check:assets                     # asset gate: 0 failures
npm run build && npm run check:bundle    # production build and size budget
npx vite preview --host 127.0.0.1 --port 4173 --strictPort    # serve the build for browser checks
```

## Which tool for which task

| Task | Use | Notes |
| --- | --- | --- |
| Rendering, materials, loaders, visual bugs | skill `threejs` | Game code is three 0.186; check APIs in `web/node_modules/three` |
| Make, convert, decimate or export a model | skill `blender-glb` | Headless Blender 5.3.0; ship through `tools/asset-pipeline/` |
| Draw calls, triangles, leaks, bundle size | skill `performance-profiling` | Headless numbers are counts, never frame rate |
| See a change working in the real game | skill `playwright-gameplay-test` | `web/scripts/lib/harness.mjs` and `window.__veyr` |
| A red check, or anything about merging | skill `ci-triage` | Classify against main; never weaken a test |
| Drive a browser by hand, screenshots, console | MCP `playwright` | Starts headless Chromium; no account |
| Network waterfall, performance trace, DOM and CSS | MCP `chrome-devtools` | Traces mean something only on a real GPU |
| Current library documentation (three, React 19, Vite, Supabase) | MCP `context7` | Free tier without a key; needs the host `context7.com` allowed |
| Pull requests, checks, logs | `gh api` (REST) | The GitHub MCP server needs a token, so it is not in `.mcp.json` |
| Deployments and the live site | Vercel connector | Project `veyrmarch` only; deploys from `main` |
| Realm database | Supabase connector | Project `veyrmarch`; read first, and ask before any write or migration |

The three MCP servers are declared in `.mcp.json` and started by `tools/mcp/launch.mjs`, which pins their
versions and picks the right browser flags for a cloud container or a developer's machine. None needs a
secret. Connectors (Vercel, Supabase, GitHub) belong to the account, not the repository: a session has
them only if its owner connected them. A tool being listed is not proof that it works; test it before
relying on it, and report what you ran.

## Rules

- **Never commit a secret**: no keys, tokens, passwords or `.env` files. Servers that need one do not go
  in `.mcp.json`.
- **No spending.** Free tools and existing subscriptions only; CC0 assets only; no generation credits,
  trials or upgrades. If a free tool needs an account or a login, stop and tell the owner exactly which
  service, which page, and what code or link is needed.
- **Tests are never weakened.** No skipping, deleting, loosening thresholds or adding gate exceptions to
  get a pass. Fix the code, or fix a script that is provably out of date while keeping its assertions.
- **Branches:** at most two new feature branches open at once. Open a pull request and report its number,
  head commit and check states; merge only when told to for that pull request.
- **Deploy** only the Vercel project `veyrmarch`, and after a merge confirm the change in the live build.
- **Evidence over claims.** Say what you ran and what it printed. A visual change needs a screenshot you
  have looked at. "Should work" is not a result.
- `web/src/game/engine/post.ts` belongs to the lighting work: ask before editing it.
- Keep repository artefacts free of model names and session details beyond the commit trailer.
