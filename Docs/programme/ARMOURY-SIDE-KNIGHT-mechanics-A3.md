# Armoury-side knight — A3

Base: `0dc5edd55ba663520d0974d11dbf07e976c2bb55`. Scope: only `keep_knight` spawn `kk2` in the Black Keep's east armoury. The knight is still the existing 260 HP spawn at local (24, 40); its model, rewards and quest behavior are not changed.

At 130 HP or below, **Anvil Drop** replaces Cleave. Sweep remains available. The knight raises its weapon for 1.4 seconds and strikes a small orange disk centered 3.1 m ahead, with a 1.6 m radius. The close pocket and the space behind the knight are safe from this strike; the knight does not lunge. The warning and hit check share the same center and radius. It uses the existing dodge, block and parry rules (34 raw damage). This is a forward-offset strike, not a self-centered pulse, line, cone or player-targeted cast.

The armoury rule still requires `kk1`; defeating `kk2` cannot unlock it. Each knight still pays 40 Crowns, with independent rolls of 60% for two Black Iron and 40% for one Steel.

**Proposal only: Anvil Scar.** A unique keepsake from `kk2` to distinguish it from the Armoury Captain. No item registration, drop chance, reward, seed or schema change is included.

## Merge notes

- Armoury Captain (`kk1`) and Throne Guard (`kk4`) edit the same Keep Knight attack selection. Preserve both original base attack slots and keep each phase gated by its own spawn key. In particular, do not move Anvil Drop into the shared Keep Knight attack list.
- Bone Gate Watch, Citadel Nave Guard, Grave Confessor, Ironclad Warlord, East-Tower Necromancer, Lanternvein and other keyed variants can overlap in `mobs.ts` imports, attack selection, origin/hit dispatch or snapshot handling. Combine the cases, keep the original fallback, and have selection and both snapshot directions resolve the same per-spawn list. Do not merge competing implementations of a single key. The existing renderer needs no special handling for Anvil Drop.

## Local reproduction

From `web/` after a production build, serve the build with Vite preview. Run `timeout -k 2s 478s node scripts/armoury-side-knight-mechanics.mjs --url http://127.0.0.1:4173/ --out <evidence-dir>`. Pass `--mobile` for 844×390 touch or omit it for 1280×720 desktop. Pass `--baseline` against the main build. The script uses debug placement and damage in a disposable solo save, not hosted co-op or an unassisted campaign run.
