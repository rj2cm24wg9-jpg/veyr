# Mob models — pending registration in `engine/models.ts`

`engine/models.ts` is owned by the character session for this batch and is not edited by the mobs work (artwork impl 17).

**Nothing is required for the mobs to work.** The nine Gobkit bodies are loaded by `web/src/game/play/gobkit.ts`
(its own `GLTFLoader` + `KTX2Loader`, because their colour atlas is embedded KTX2 and the loader in `models.ts` has no
Basis decoder) and animated through the existing, exported `ModelActor`. `play/mobs.ts` maps them in its `MODELS` table.

If the owner of `models.ts` later wants one loader for everything, the registration is:

1. In `loadModel`, give the shared `GLTFLoader` a `KTX2Loader` (`setTranscoderPath(`${BASE_URL}basis/`)`, `detectSupport(renderer)`)
   so a model with `KHR_texture_basisu` loads even when the `veyrmarch.ff.ktx2` atlas flag is off (PR #96 lesson).
2. Then `gobkit.ts` can be reduced to the URL table `GOB` and `groundActor`, and `loadGobkit` replaced by `loadModel`.

Models (all `class: creature`, `placement: near`, CC0-1.0, Gobkit — see `ASSET_REGISTER.csv`):

| File | Mob kind(s) | Clips |
| --- | --- | --- |
| `shared_mob_boarhelmspearman_a.glb` | bandit | Attack Death Special Hit Idle Run Walk |
| `shared_mob_wolfqueen_a.glb` | bandit | same |
| `shared_mob_orcshieldbearer_a.glb` | redcap | same |
| `shared_mob_werewolfcaptain_a.glb` | kennelmaster | same |
| `shared_mob_bloodironknight_a.glb` | keep_knight | same |
| `shared_mob_sheetghost_a.glb` | ghost | same |
| `shared_mob_stitchedbrute_a.glb` | zombie | same |
| `shared_mob_tombmummy_a.glb` | crypt_dead | same |
| `shared_mob_minion_a.glb` | goblin | idle attack dead (no walk/run/hit: idle is reused) |
