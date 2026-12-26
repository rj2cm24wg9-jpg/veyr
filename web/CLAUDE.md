# The web game: backup and reference

**No new work here.** Godot is the game now (`../CLAUDE.md`, Charlie, 25 Dec 2026). This folder is read for behaviour, data,
words and assets, and it still serves veyrmarch.vercel.app. `native-godot/` reads `src/` and `public/audio/` for its tables and
sound tests, so nothing here is moved or renamed either. A change needs Charlie's word for it, and then these rules hold.

Vite 6, React 19 menus/HUD, three 0.186 world, TypeScript, Supabase online realm + local PGlite single-player saves.
How it is laid out and how the realms work: `README.md` here. The whole browser version as it stood on 25 Dec 2026 is on branch
`legacy/threejs`.

## Commands (from `web/`)
```sh
npm ci                                   # once
npx tsc --noEmit -p . && npm test        # types + unit tests (full suite, once at end)
npm run seed && git status --short       # regenerates server/seed.sql; must leave no diff
npm run check:assets                     # asset gate: 0 failures
npm run build && npm run check:bundle    # production build and size budget
npx vite preview --host 127.0.0.1 --port 4173 --strictPort
```

## Controls (so screenshots don't need re-deriving; source `src/game/bindings.ts`)
WASD/arrows move, Shift sprint, J attack, Space/K dodge, F block, Q ember, H quick heal, G steed,
T target lock (Z/X cycle), E interact/place, I/Tab bag, V perspective, M map, B build mode,
R rotate, X salvage. Touch controls render on mobile; verify both.

## Budgets
- Low tier ≤120 draw calls, ≤250k main-pass tris, 0 shadow tris; never make Low worse. Check a real mobile size, touch targets,
  no overlap/clipping.
- Headless/SwiftShader numbers are counts, never frame rate. FPS claims need a named real device/GPU.

## Checks
- `.github/workflows/ci.yml` runs everything, only when something the web game is made from changes. Full regression is preserved
  before production deployment.
- Known pre-existing failures: no-Continue save/reload signature, bowstaff test, location-notice and black-frame browser
  families — never claim fixed without fresh evidence.

## Deploy
Only Vercel project `veyrmarch` (`prj_oeaYJFmdFkvuggYEJEY0Mv6BZAyH`), never veyr/web. Git-linked to `main`; a push that changes
nothing here builds nothing. Check live first, hand-deploy only if new code isn't live. In a fresh worktree: `rm -rf .vercel`, copy
the main checkout's `.vercel/` in, verify the id in `project.json`.
