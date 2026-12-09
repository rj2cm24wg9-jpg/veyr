# Veyrmarch — VS Code development workspace

Migrated 9 Dec 2026 from the local Git clone (`codex-work/veymarch`) after the
GitHub account `charliebrock2004` was suspended. **No GitHub access is needed
for any of this.** Local Git is the version control; the live site is untouched.

## Workspace location

- Game repo: `/home/hatch/workspace/veyrmarch` (this folder)
- Multi-root workspace file: `/home/hatch/workspace/veyrmarch.code-workspace`
  (adds the docs/run-log folder and the Meshy asset library as extra roots)
- Original clone (untouched, keep until Charlie approves deletion):
  `/home/hatch/workspace/goals/veyrmarch-game-keep-improving-it/codex-work/veymarch`

## State at migration

- Branch `main` at `5b9cce4` — Merge PR #113 (zone-loading test fix), the true
  latest main. All 130 refs preserved, including open work:
  `claude/survival-01-hunger-food` (#82, d9602b7),
  `claude/wildlife-01-living-ecosystem` (#84, a4e37c7),
  `copilot/mineshut-followup` (#114, aeef1ba),
  `codex/graphics-batch2/3/5`, `codex/reuse-kiln-loom` (#85/#86/#87/#90/#93).
- The only uncommitted change in the old clone was a staged copy of the #113
  fix in the mobs-verify worktree — byte-identical to merged `5b9cce4`, so
  nothing was lost. Untracked bench output
  `Docs/perf/bench/2026-12-09-f249fdc/` was copied in.
- No secrets live in the repo (only `web/.env.example`). Supabase keys are
  public publishable keys baked into the build; the build works without them
  (Single Player uses local PGlite; online Realms need the keys or the local
  realm dev server: `npm run realm`, then open the game with `?realm=local`).

## How to open it

- **On this machine (Muse):** `code --no-sandbox ~/workspace/veyrmarch`
  (runs as root, so `--no-sandbox` is required), or open the multi-root file:
  `code --no-sandbox ~/workspace/veyrmarch.code-workspace`.
- **In a browser (code-server, same files):** http://localhost:8080 — password
  in `/home/hatch/.config/code-server/config.yaml` (change it there).
  code-server is kept running by a cron keep-alive; start it by hand with:
  `code-server --bind-addr 127.0.0.1:8080 --auth password ~/workspace/veyrmarch`
- **From Charlie's Mac (Remote-SSH, best experience):** install VS Code on the
  Mac, install the Remote-SSH extension, connect to this machine over
  Tailscale (see "Remote access" below), open `/home/hatch/workspace/veyrmarch`.
  It is the same files Muse edits — no second copy.

## Commands (run from `web/`)

- `npm ci` — install dependencies from the lockfile
- `npm run dev` — Vite dev server on http://localhost:5173
- `npm run build` — production build (`tsc --noEmit && vite build`)
- `npm test` — full test suite (node --test)
- `npm run preview` — serve the production build on http://localhost:4173
- `npm run realm` — local realm dev server (online-play equivalent, local only)

VS Code tasks for all of the above are in `.vscode/tasks.json`
(Terminal → Run Task), and a Chrome debug config in `.vscode/launch.json`.

## If the VM is replaced

The workspace under `/home/hatch/workspace` survives (home persists), but the
`code` / `code-server` installs in `/usr` do not — a VM replacement on
9 Dec 2026 wiped both, and the keep-alive cron reinstalled them. Recovery is
automatic: `~/workspace/veyrmarch-keepalive.sh` (run every 15 min by the
`veyrmarch-code-server-keepalive` cron) reinstalls code-server from the cached
`.deb` files in `/home/hatch/workspace/veyrmarch-installers/` if the binary is
missing, then restarts it. If that ever fails, reinstall by hand with:

```sh
sudo dpkg -i ~/workspace/veyrmarch-installers/vscode.deb ~/workspace/veyrmarch-installers/code-server.deb
sudo apt-get install -f -y
```

(Installers are cached in `~/workspace/veyrmarch-installers/` so no download
is needed. Download to `$HOME`, not `/tmp` — `/tmp` is a 512 MB tmpfs and
fills up.)

## Remote access

- **Tailscale (planned):** join this machine to Charlie's Tailscale network,
  then code-server / SSH are reachable privately from his Mac with no public
  exposure. Nothing is exposed to the public internet.
- **Vercel:** the live site deploys from GitHub, so automatic deploys are
  paused while the account is suspended. The live site itself is unaffected.
  Manual deploys from this workspace are possible with the Vercel CLI once
  GitHub is back, or by deploying the local build output directly.
- **Supabase:** the game talks to Supabase directly (no GitHub involved);
  unaffected.

## Backups

- Local backup: `/home/hatch/workspace/veyrmarch-backup-<date>.tar.gz`
  (full repo including `.git`). Restore: extract and open the folder.
- The original clone is also still in place as a second copy until Charlie
  approves its removal.

## Rules that still apply

- Veyrmarch stays the same game; no restart, no rebuild.
- Artwork-first: finish and integrate existing work before new branches.
- Max TWO open feature branches during implementation.
- Do not start the long-term roadmap until the artwork update is complete
  and live.
- £0 wherever possible; no purchases, no new subscriptions.
- Do not push to GitHub or touch remotes until the account is reinstated.
