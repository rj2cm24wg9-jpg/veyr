# AWS6 — Weather & Seasons Gap Audit

| Field | Value |
|---|---|
| Status | **AUDIT** — gaps/proposals marked; nothing here is approved or implemented |
| Base | detached `129b83d` (worktree `veyrmarch-aws6-5`, no branch) |
| Intent | Notion: dynamic weather/seasons; Prompt 9 "WEATHER-01 living weather and seasons" |
| Provenance | AWS Opus 4.6 attempt 19 Dec 23:2x GMT rate-limited ("Too many tokens per day", $0, not retried); audit completed by coordinator from code/grep below |
| Marks | `[V]` verified in code/grep at base · `[P]` proposed / not verified |

## Verdict

| Intent | State |
|---|---|
| Dynamic weather | **Largely done** `[V]` — WEATHER-01 is live code, not a scaffold stub |
| Seasons | **Absent** `[V]` — no season/calendar system exists |
| Per-zone climate | Done for 6 lands + 5 roofed mappings `[V]`; snow never falls naturally `[V]` |
| Multiplayer determinism | Done by construction `[V]` — pure function of shared world clock |
| Gameplay effects | Thin `[V]` — wildlife foul-weather + NPC remarks; no survival/farming/combat coupling found |
| Visuals + audio | Done `[V]` — precip layer, fog/light/sky, lightning/thunder, rain ambience |

## What exists `[V]`

- `web/src/game/systems/weather.ts` (163 lines, pure, no three.js): `Weather`
  {cloud, precip, storm, fog, wind} each 0..1; `weatherAt(seed, hours, climate)`
  smooth-noise fronts several hours wide; `weatherSeed` (FNV hash of world id);
  `stepToward` easing; `fixedWeather` for harness/scripted scenes;
  `weatherLabel`/`weatherLine` (clear/overcast/rain/storm/fog/snow + player lines);
  `lightningGap`.
- `CLIMATE` per land: `over, kingdom, hunt, mire, keep, waste` with
  wet/storm/fog/wind leans; Keep has `floor: 0.7` (rain never fully stops);
  Wasteland `wet: 0` (ash instead). Dawn mist is hour-of-day gated in `weatherAt`.
- Determinism: weather = f(world seed, day×24+hour, climate); header states
  nothing stored/sent — Realm players sharing `vm_heartbeat` clock derive the
  same sky; sleeping moves weather with the clock.
- `web/src/game/engine/atmosphere.ts`: `WeatherScaffold` — one batched
  camera-following precip layer (rain `LineSegments` / snow `Points`,
  quality-scaled 260/520/900, wind lean); `ATMOSPHERE` fog/haze/tint profiles
  for over/kingdom/mire/keep/waste.
- `Game.ts` integration: `LIVE_WEATHER` gate (on in normal play; off for
  bench/seed/frozen/webdriver; `?weather=live|zone`, `__veyr.setWeather`);
  eased `wx` drives sun/hemi dimming, fog colour+density, sky cloud/storm,
  post weather grade, `shared.wind`, lightning flash + delayed `audio.thunder()`;
  label changes announced via `weatherLine`; NPC `ambientRemark` reads
  `wxLabel`; wildlife `env.sky.foul = max(precip, storm, fog)` (LIVING-02);
  roofed zones inherit land weather via `WX_LAND`
  (castle/mine/burger→over, kennel→hunt, citadel→waste), heard not seen.
- Audio: `veyrmarchMusic.config.ts` rain ambience override when weather is
  rain/storm outdoors; `amb_rain` loop exists in `samples.ts`.
- Tests: `weather.test.ts` (121 lines, 10 tests) — same-sky determinism,
  0..1 bounds, smoothness, per-land character, rain-spell duration,
  thunder/mist rules, labels/lines, easing, lightning cadence.

## Gaps

1. **No seasons at all** `[V]` — grep `season|calendar|dayOfYear|month` over
   `web/src/game` hits only flavour text ("Seasoned oak", NPC lines, a codex
   title). No year cycle, no seasonal climate shift, foliage/ground change,
   day-length change, or seasonal events. This is the headline gap vs intent.
2. **Snow is unreachable in live play** `[V]` — `Climate.cold` exists and
   `weatherLabel`/`Game.ts` branch on it, but no `CLIMATE` entry sets
   `cold: true`; snow only via scripted `?weather=snow`/`fixedWeather`.
   There is no temperature model to turn rain to snow.
3. **No temperature / exposure** `[V]` in supplied weather code — no cold/wet
   survival meter, shelter benefit, or clothing/gear interaction; hunger
   exists separately (`systems/hunger.ts`) with no weather coupling found `[P] verify`.
4. **No ground state** `[V]` in weather/atmosphere code — no wetness,
   puddles, snow accumulation/melt, mud, ice, or footstep-surface change
   (snow footstep cues exist in audio02 but nothing sets that surface `[P] verify`).
5. **Gameplay coupling is thin** `[V]` — only wildlife `foul` and NPC remarks
   found; no farming growth/irrigation, fire/cooking, visibility/stealth,
   ranged-combat, mount, or spawn-rate effects found by grep `[P] verify each`.
6. **No forecast / planning surface** `[V]` — label + change line only; no HUD
   forecast, almanac, or NPC forecast, despite `weatherAt` making future
   weather computable for free.
7. **Coverage seams** `[V]` — `ATMOSPHERE` has no `hunt` profile (CLIMATE
   does); zones outside CLIMATE/WX_LAND get no climate (`wxTo` stays CLEAR).
   Which live ZoneIds fall through is `[P] verify` against zone registry.
8. **Wind is cosmetic** `[V]` — leans precip, grass/trees via `shared.wind`;
   no projectile, sailing, sound-propagation, or spread-of-fire effect found.

## Proposed smallest slices `[P]` — all reuse determinism, no new tables/messages

1. **Season as pure function of world day**: `seasonAt(day)` in
   `systems/weather.ts` (e.g. 4 seasons × N days, tunable), returning climate
   modifiers (wet/storm/fog/wind deltas + temperature offset). `weatherAt`
   gains optional season input; same seed+clock ⇒ same season on every client,
   sleeping advances it. Mirror `weather.test.ts`: bounds, smoothness across
   season boundaries (blend, don't step), per-land character preserved.
2. **Temperature + natural snow**: derive temperature from season + hour +
   climate; precip renders snow below threshold (replaces/augments `cold`),
   label/line already support snow. First visible payoff of seasons.
3. **Seasonal grade/foliage tint** via existing post grade + `ATMOSPHERE`
   tint lerp — cheapest "world looks different" win; screenshot Low/Medium/High,
   never worsen Low tier.
4. **Forecast line**: compute `weatherAt` +6h/+12h for a HUD/almanac/NPC line;
   zero storage. Pairs with farming/shelter planning later.
5. **One gameplay coupling**: pick one — crop watering/growth from precip,
   or wet/cold exposure eased by shelter/fire — server-checked where it
   grants advantage in Realms; the rest stays client-derived.
6. **Ground wetness** (shader/terrain tint from recent precip integral,
   itself a pure function of clock) before any accumulation geometry.

Order rationale `[P]`: 1–2 make seasons real and visible; 3 sells it;
4–6 deepen only once the cycle is felt in play. Each slice: pure-system
tests first, then Game.ts wiring, then live screenshot verification.
