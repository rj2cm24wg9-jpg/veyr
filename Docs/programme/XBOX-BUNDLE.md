# What the Xbox pack holds (Godot, Xbox first)

Read from the packs GitHub built on 26 December 2026, not from the source tree. `web/` is the reference and fallback and is
not covered. Made with `tools/xbox-bundle/manifest.mjs` (its first lines say how); tests:
`node --test tools/xbox-bundle/manifest.test.mjs`. It reports only. Whether a package may ship is decided by `xbox/validate`,
and makers and licences are kept by hand in `native-godot/ASSETS.md` and `native-godot/data/models.json`.

## For other lanes

1. **Neither pack is the whole game (integration prep).** `main` has no `art/heroes` and no menu fonts.
   `claude/sharp-archimedes-g0u5b1` has them, but not the caves under the land (`scripts/mining/land_*`, `cave_*`,
   `deep_source`) or the village and foe sounds (`scripts/audio/*_sound`, `hearing`, `fetch`, `sound_captions`). A package
   from either one loses something the other shows.
2. **Heroes are 127 MB of the larger pack (characters, performance).** Each of the five has a 2048 colour and a 2048 relief
   picture at 5.6 MB each: 56 MB together. How many are in memory at once was not looked at.
3. **One licence is still open (Charlie).** `ASSETS.md` on that branch marks the heroes' tunic, trousers, boots and Aldric's
   beard "open", and `art/heroes` is already in its pack. `export_presets.cfg` does not hold it back.
4. `data/boss_moves.json` (21 kB, `main`) is named by a test only, by no script of the game.

## The packs

### `main` fa6d2aee6

Godot 4.8.0. 1253 files, 52.4 MB; 49.3 MB of it is art and sound. Damaged files: none.

| Folder | Files | MB packed | Maker and licence written in |
| --- | --- | --- | --- |
| `art/people` | 29 | 25.6 | data/models.json, ASSETS.md |
| `audio/themes` | 32 | 11.7 | ASSETS.md |
| `art/gather` | 9 | 4.2 | data/models.json |
| `audio/synth` | 323 | 3.6 | ASSETS.md |
| `audio/music` | 3 | 2.4 | ASSETS.md |
| `art/places` | 7 | 1.3 | data/models.json |
| `audio/sfx` | 33 | 0.4 | ASSETS.md |
| `audio/amb` | 6 | 0.2 | ASSETS.md |
| `icon.svg` | 1 | 0.0 | ASSETS.md |

- Assets with no maker or licence written: none.
- In the source and left out: 61, of which 61 are held in `export_presets.cfg`. The rest: none.
- In the pack with no source file (Godot's own output): `player.scn`, `main.scn`, `bus_layout.res`, `deep.scn`, `global_script_class_cache.cfg`, `uid_cache.bin`, `project.binary`.
- Largest: `art/gather/over_plant_nettle_a_nettle_plant_diff-nettle_plant_alpha.webp` 1.4, `art/people/bramble_relief.webp` 1.4, `art/people/mabry_relief.webp` 1.4, `art/people/bramble_coat.webp` 1.4, `art/people/mara_relief.webp` 1.4.

### `claude/sharp-archimedes-g0u5b1` 6dc9199c7

Godot 4.8.0. 1421 files, 179.7 MB; 176.5 MB of it is art and sound. Damaged files: none.

| Folder | Files | MB packed | Maker and licence written in |
| --- | --- | --- | --- |
| `art/heroes` | 111 | 127.1 | ASSETS.md |
| `art/people` | 29 | 25.6 | data/models.json, ASSETS.md |
| `audio/themes` | 32 | 11.7 | ASSETS.md |
| `art/gather` | 9 | 4.2 | data/models.json |
| `audio/synth` | 323 | 3.6 | ASSETS.md |
| `audio/music` | 3 | 2.4 | ASSETS.md |
| `art/places` | 7 | 1.3 | data/models.json |
| `audio/sfx` | 33 | 0.4 | ASSETS.md |
| `audio/amb` | 6 | 0.2 | ASSETS.md |
| `scripts/ui` | 3 | 0.1 | ASSETS.md |
| `icon.svg` | 1 | 0.0 | ASSETS.md |

- Assets with no maker or licence written: none.
- In the source and left out: 61, of which 61 are held in `export_presets.cfg`. The rest: none.
- In the pack with no source file (Godot's own output): `player.scn`, `main.scn`, `bus_layout.res`, `deep.scn`, `global_script_class_cache.cfg`, `uid_cache.bin`, `project.binary`.
- Largest: `art/heroes/aldric_normal.webp` 5.6, `art/heroes/hallam_normal.webp` 5.6, `art/heroes/isolde_normal.webp` 5.6, `art/heroes/aldric_base.webp` 5.6, `art/heroes/corin_normal.webp` 5.6.
- Against the older pack: 127.2 MB more, 198 new files, 30 gone.

"Written in" means the page or record names that file, its model or its folder. It does not say the licence was checked.
