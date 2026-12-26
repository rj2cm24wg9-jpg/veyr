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
3. **Held by the owner, 26 December 2026: the heroes' tunic, trousers and boots, and Aldric's beard and moustache.** Their
   files say both CC0 and AGPL3 (`Docs/art/RIGHTS_PEOPLE.md` on that branch). They must not ship while that is open.
   They are cut into the five bodies (`art/heroes/<name>.res`) and painted into the same picture sheets, so the
   `exclude_filter` in `export_presets.cfg` cannot hold them alone: leaving them out leaves out all five heroes. So:
   - no package with `art/heroes` ships until the parts are replaced, or a written licence line from their maker is filed;
   - the replacement is the characters lane's: `RIGHTS_PEOPLE.md` names three CC0 garments, not yet fitted or tried;
   - the nine suits of armour are not part of this hold, but they are worn over these bodies.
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

## The guard, and which package is which (26 December 2026)

`tools/xbox-bundle/held.json` lists the held parts: 21 files, the five bodies, their pictures and Aldric's hair picture.
`guard.mjs` fails any pack that holds one, by its path or by its bytes. In CI the build lane starts it: [XBOX-GUARD-CI.md](XBOX-GUARD-CI.md).

```sh
unzip -p Veyrmarch_<version>_x64.msix Veyrmarch.pck > game.pck
node tools/xbox-bundle/guard.mjs game.pck          # 0 nothing held, 1 held or damaged, 2 could not be read
node --test tools/xbox-bundle/*.test.mjs
```

A body dressed anew under its old name fails until `remade` in `held.json` names it, with what it wears now, its licence and the
commit. Its old bytes fail even then. The whole hold ends only with `cleared` and written evidence, which is the owner's word.
A pass covers this hold only. The 61 held recordings are `xbox/validate`'s check; the third column is a count, not the guard.

Read from the packages GitHub built, not from Drive. Nothing in Drive was looked at or changed.

| Package | Built from | Held clothes | Held recordings | What it is |
| --- | --- | --- | --- | --- |
| **0.2.18.0** | `76bb0eea0`, lane 6 | None, passes | 0 of 61 | **The install candidate**: the newest finished package here with lane 6's game and nothing held. Its CI run failed one job (`loses-the-card`) and it lacks the later crash fixes |
| 0.2.20.0 | `3e27787fd`, crash lane | None, passes | **61 of 61** | Not a replacement: held recordings, and 30 scripts of 0.2.18.0 are missing |
| 0.2.24.0 | `6dc9199c7`, lane 6 | **All 21, fails** | 0 of 61 | Held by the owner's decision. All its CI jobs passed, which says nothing about the licence |
| 0.2.25.0 | `fa6d2aee6`, `main` | None, passes (game file; package not finished) | 0 of 61 | **The one to watch**: nothing held, all of 0.2.18.0's files, and the crash fixes. Not a candidate until its run passes and it is validated |
| 0.2.26.0 | `9a8f4e193`, crash lane | None, passes | **61 of 61** | As 0.2.20.0 |
| 0.2.28.0 | `1cb7a3f79`, lane 6 | **Fails**, game file read (package not finished) | Not read | Its changelog names the five people as the hero, so the hold covers it as it stands |

0.2.18.0's `.msix`: 62,404,758 bytes, SHA-256 `f349e71a5b818e22bc0db06951844d0f57a7c6288cc8f7feb598f7bc951aeb29`.
No Godot package is confirmed on a console. A console is expected to refuse a lower number over a higher one, so installing a
held or older-game build with a higher number would also block the way back to 0.2.18.0.

## The install candidate in Drive, checked 26 December 2026

Folder "Ready to Install / Veyrmarch Godot 0.2.18.0 - READY TO INSTALL". Read only; nothing in Drive was changed.

| Check | Result |
| --- | --- |
| `.msix` in Drive against `SHA256SUMS.txt` | **Not computed.** Drive's connector refuses files over 10 MB. Its size is the right one: 62,404,758 bytes |
| GitHub's original (run 51847102125) against `SHA256SUMS.txt` | Match: `f349e71a5b818e22bc0db06951844d0f57a7c6288cc8f7feb598f7bc951aeb29` |
| Certificate and VCLibs in Drive against `SHA256SUMS.txt` | Both match, downloaded and hashed; the same bytes as GitHub's |
| Version, in the original | `Veyrmarch.Game` 0.2.18.0, x64 |
| Signature, in the original | Holds, over all nine files; signed by the certificate in Drive, `6B53371072A1FDA9FE3283231271C7E5D00A0333` |
| Dependency | VCLibs x64 14.0.33519.0 is in the folder; the package needs 14.0.30704.0 or newer |
| Held parts, in the original | 0 of 61 recordings, 0 of 21 hero files |

To close the first line, on a computer that has downloaded the `.msix` from Drive, compare with the hash above:

```powershell
Get-FileHash .\Veyrmarch_0.2.18.0_x64.msix -Algorithm SHA256
```

## The held clothes are replaced on the characters branch (26 December 2026, 10:30 UTC)

`c6a478336` on `claude/busy-bohr-4zvn3y` dresses all five heroes anew. `remade` in `held.json` now names the 21 files, so a pack with
the new ones passes. The hold itself stands: **the old files still fail**, in 0.2.24.0, 0.2.28.0 and lane 6's 0.2.42.0, all 21 each.

Checked here before vouching, old bodies (`b8d7c2500`) against new:

- None of the 21 old source files is left in `art/heroes` under any name.
- Points within 1 mm of an old one: tunic, sleeves, trousers and boots 0 to 1 %; face, eyes and hands 95 to 100 %, which shows the
  comparison works. Only a belt remnant of Hallam's (106 points) and Aldric's beard come nearer by chance: neither shares one exact point.
- The painted sheets, looked at: the old garment pieces are gone from all five.

Taken from `Docs/art/RIGHTS_PEOPLE.md` there, not checked here: the licences themselves. The Meshy models stand on the owner's decision
of 11 December, not on proof per file; the skins of Corin and Isolde are CC0 by their pack's index only.

Before a package with them ships:

- [ ] Lane 6 joins `c6a478336` (no pack has been built from it yet)
- [ ] The game's credits page shows `PersonLook.CREDITS`: CC BY 4.0 asks for the Meshy credit. Today it still names the old clothes
- [ ] Validation adds the same `remade` words to its list, or its gate refuses the new bodies

## The skins of Corin and Isolde are held (26 December 2026, 11:20 UTC)

Charlie: "do NOT ship Corin/Isolde skins while skin files state no licence". They are in `corin_base.webp` and `isolde_base.webp`, so the
guard refuses every package with those two, `c6a478336` too.

What is written about them: the makers' pack pages ([skins01](https://static.makehumancommunity.org/assets/assetpacks/skins01.html),
[skins02](https://static.makehumancommunity.org/assets/assetpacks/skins02.html)) name each skin, MargaretToigo and "CC0", read today. The
files say nothing; the asset's own pages (nodes 1134 and 1136) answer 404. The same kind of page said CC0 of the held clothes, whose
files said AGPL3, so it is not enough. **The way out: paint both with a MakeHuman system skin, whose files say CC0** (characters lane).

**Painted anew in `6bb409aed` (11:25 UTC), checked here:** Corin and Isolde now have the MakeHuman team's `young_caucasian_male` and
`young_caucasian_female`; both files, read in the makers' own pack, say "explicitly released as CC0". Corin's sheet looks almost as before
because the held skin was itself that same picture, tinted. The guard passes the new sheets and refuses the six as they were.

Package 1: main `1a765b4f7`, package 0.2.51.0: 1,223 files, all whole, nothing held, no `art/heroes`, 53,258,412 bytes (0.2.44.0: 52,437,264).
