# VQ scenes (GX-A01)

The fixed visual-quality cameras, the script that captures them, and the stored baselines that later graphics work is compared against. The gate itself is in `../GRAPHICS_PERFORMANCE_AND_QUALITY_TIERS.md` §6.

| What | Where |
| --- | --- |
| The 34 cameras (27 regional, 4 bosses, 3 characters) plus 2 extra dusk/night cameras | `web/scripts/vq/vq-scenes.json` |
| Capture, contact sheet, before/after | `web/scripts/vq/vq.mjs` (`lib.mjs`, `pw-shim.mjs`) |
| Tests | `web/scripts/vq/vq.test.mjs` |
| Stored baselines | `baseline/<tier>-<width>x<height>-<device>/` |

## Status

**Done, HEADLESS only:** all 34 scenes (41 images with boss and character frames and the 2 extras) captured at Low on a software renderer from commit `60dcf9b`: `baseline/low-1280x720-headless/`.

**Outstanding (needs hardware this session did not have):**

- Desktop High on a real GPU, 1920×1080. Not captured.
- Reference phone, Low and Medium. Not captured.

Until those exist the VQ gate cannot approve anything: a HEADLESS image shows layout and shading on a software renderer and is never the approval image (§6.3) and never performance evidence.

## Running it

From `web/`, with a production build being served (`npm run build && npx vite preview --host 127.0.0.1 --port 4173`):

```sh
# HEADLESS, Low (what the stored baseline is). About 25 minutes on a software renderer.
node scripts/vq/vq.mjs capture --quality low --baseline

# Desktop with a real GPU, High, 1920x1080. --device is required and is written on every sheet.
VQ_HEADED=1 node scripts/vq/vq.mjs capture --gpu --quality high --w 1920 --h 1080 --device "RTX 3060, Windows 11, Chrome 131" --baseline
#   VQ_CHROME=/path/to/chrome uses an installed Chrome instead of Playwright's Chromium.

# Phone: plug it in, open the game in Chrome on the phone, set the tier in the game's settings, then
adb forward tcp:9222 localabstract:chrome_devtools_remote
node scripts/vq/vq.mjs capture --cdp http://127.0.0.1:9222 --quality low --device "Pixel 6a, Android 15, Chrome 131" --url http://<this machine>:4173/ --baseline

# After a graphics change: capture again (no --baseline), then compare with the stored baseline of the same tier, size and device
node scripts/vq/vq.mjs capture --quality low --out vq-out/after
node scripts/vq/vq.mjs compare --after vq-out/after          # writes vq-out/after/compare/{compare.md, pairs-sheet.jpg, pairs/*.jpg}

node scripts/vq/vq.mjs check                                  # validate vq-scenes.json
node --test scripts/vq/vq.test.mjs
```

Pass `--scenes-file PATH` to validate and capture an alternate scene file; the manifest hashes the file that was read.

The script decides HEADLESS or REAL DEVICE from the WebGL renderer string, not from a flag: SwiftShader or llvmpipe is always labelled HEADLESS, and a real GPU is refused without `--device`. The `--gpu`, `--cdp`, `VQ_HEADED` and `VQ_CHROME` paths have **not been run** (no GPU or phone here); expect to fix small things on first use.

`compare.md` has one row per scene with a difference number, the before/after draw calls and triangles, and empty *Owner mark* and *Note* columns for the better/same/worse sign-off. The numbers only point at what moved.

## What each capture holds fixed

- **Camera:** zone, position, yaw and pitch from `vq-scenes.json`. The script puts the player back if anything moves it.
- **Time:** the scene's hour is re-applied before every frame. `__veyr.setHour` alone does not hold: the clock runs on and the 5-second heartbeat pulls the hour back to the server clock.
- **Settling:** the image is taken once sun, sky light, exposure, fog and the loaded geometry/texture counts are unchanged over three readings six frames apart. A scene that never settles within `--settle-max` seconds is still captured and marked NOT SETTLED on the sheet and in the manifest, with the reason.
- **Seed:** the gameplay seed (`__veyr.seed`) and a seeded `Math.random` are restarted at each scene.
- **HUD:** hidden (`--hud` keeps it).
- **Manifest:** `manifest.json` records the renderer string, tier, viewport, commit, a hash of `vq-scenes.json`, and per image the position reached, lighting values, draw calls, triangles and mean luminance.

## Known limits

- **Weather is not controllable.** Every scene still has `weather: "zone"` because the game has no weather system yet. A weather system and `setWeather` belong to GX-E05 (`engine/weather.ts`); GX-A01's capture script already calls `setWeather` if the game ever exposes it.
- **Close camera and fallback.** `Game.ts` exposes the dev hook `__veyr.camDistance(d: number | null)`: it holds the gameplay camera at a clamped distance in metres and snaps back to the normal follow distance when passed `null`. Character scenes may set `dist` (a 1.2–12 m distance, player and NPC scenes only) and optionally `closeClip` (the same normalized `[x, y, width, height]` format as `clip`) to crop the close-camera image. With the hook, `dist` is applied before capture and no `closeClip` means the full frame is used. Without the hook, older builds ignore `dist` and use the scene's existing `clip` crop. VQ-char-1 and VQ-char-2 use 2.4 m with no `closeClip`, retaining their clips as the older-build fallback.
- **Tanic is not pinned.** He walks a route the seed does not fix, so his camera is placed relative to wherever he stops. The background of `VQ-char-2` can differ between runs; judge the character, not the backdrop.
- **Not pixel-identical between runs.** Animation phase (grass, idle poses, particles, wandering villagers and mobs) depends on wall-clock time. Two captures of unchanged code differ by a small amount; see the repeatability figures below before reading meaning into a small difference number.
- **Boss frames are timed in game seconds** after the intro starts and after it ends, with god mode on. The boss's own moves after the intro use the seeded rng, but frame timing on a slow machine can still shift the pose.
- **Cameras marked "GX-A01-defined"** in `vq-scenes.json` are the ones the docs left to this task (the third camera of most regions). Their `note` says how each was chosen. Changing any camera invalidates the baselines: add a new id instead.

## Repeatability (HEADLESS, measured)

The current baseline was compared with the previous HEADLESS baseline merged in PR #32 (commit `c78603c`, crop close-ups) using `vq.mjs compare` (mean absolute difference per colour channel, 0–255). The three full-frame character images changed dimensions from the old crops, so 38 of the 41 images have a comparable pixel difference:

| Images compared | Median difference | At or under 5 | Worst |
| --- | --- | --- | --- |
| 38 | 2.4 | 34 | `VQ-boss-cookie-intro`, 43.34 |

- The 38 same-size images have a median difference of 2.4; 34 of them are at or under 5.
- The new full-frame close-ups are 1280×720, versus the previous crops of 512×576 for VQ-char-1 and 320×396 for VQ-char-2, so their differences are not measured.
- The only comparable image above 10 is `VQ-boss-cookie-intro` at 43.34. Other largest differences are `VQ-boss-grave_king-fight` 9.30, `VQ-citadel-2` 7.59, `VQ-over-2` 7.37 and `VQ-keep-3` 4.29. `VQ-char-3` is 1.63.

## Open faults found by the baseline

- **Night does not read as night.** `VQ-x-night` (22:30) measures 51% of the brightness of the same camera at noon, and dusk 49%; the script's rule is under 35%. The hour is held and the lighting had settled, so this is the game's lighting at Low, not a capture error. `manifest.json` records it as `nightCheck.nightReadsAsNight: false`. The card says "visibly night after settle or a bug is filed": this is that bug, for the lighting tasks.
- **Cookie's intro camera clips into the boss** (above).

## Safeguards in the script

- **`--baseline` is all or nothing.** It refuses `--scenes`, captures into `<baseline>.incoming`, and replaces the stored baseline only when every image succeeded. A failed run stays in `.incoming` and the old baseline is untouched.
- **A lowered tier fails the image.** The game drops Medium/High by itself when the frame rate stays under 24. The script checks the tier before every image and fails the image if it changed, so a Low image is never filed as Medium or High.
- **`--cdp` uses a separate browser context**, so the capture does not play on a character saved in the attached browser. A browser that cannot make one (Chrome on Android may not) is refused unless `--profile-ok` is passed, which means "this profile holds no save worth keeping": the run teleports the character and records discoveries. Not run on a device.
