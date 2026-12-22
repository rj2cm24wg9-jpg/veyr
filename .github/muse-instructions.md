# Veyrmarch — Copilot instructions

Full rules: `CLAUDE.md` in repo root (single instruction file; `AGENTS.md` points there).
Browser-first dark-medieval action RPG (three.js), live veyrmarch.vercel.app. Improve existing
systems; never restart, never sacrifice functionality/multiplayer for visuals.

- Visible gameplay first, nearly-finished first; max two open feature branches, one merge at a
  time; never force-push; never weaken/delete tests to go green.
- Targeted test once while iterating, full suite once at end; no benchmark/reruns unless asked.
  Classify failures against main from readable logs; merge past only proven pre-existing ones
  (no-Continue save/reload, bowstaff, location-notice, black-frame families).
- Done = merged, deployed to Vercel project `veyrmarch` only, verified live with screenshots/perf,
  desktop + mobile, MP and save/reload intact.
- Painted Dusk: painterly, warm amber light, cool violet shadows, bone/soot/moss/copper/antique
  gold; never photoreal/Roblox-like. Low ≤120 draw calls / ≤250k tris, never worse.
- £0 default; graphics cap £20 lifetime (£16 spent, £4 left), audio £0. Assets Drive-first,
  licence-checked: Meshy CC-BY-4.0 + attribution, Quaternius QAL quarantined, permissive reuse only.
- No live DB migration without Charlie's explicit approval. Preserve item/save IDs.
- Pilot measurement per task: credits, time, quality, test success, merge result, visible live
  improvement, supervision needed. Escalate money/security/migrations/licence exceptions to Charlie.
