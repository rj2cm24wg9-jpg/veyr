# Motion-Comfort Verification — Terrain / Mining Support

**Lane:** AWS (supporting) → Primary (terrain engine)
**Scope:** Camera shake, head-bob, and field-of-view comfort options
**Source file (read-only reference):** `web/src/game/data/bosses.ts`

---

## 1  Purpose

Verify that any proposed motion-comfort settings (camera shake intensity,
head-bob amplitude, field-of-view overrides) can be introduced without
breaking multiplayer fairness or save integrity.  All proposals below are
marked **PROPOSAL** and require primary-lane acceptance before implementation.

---

## 2  Relevant Gameplay Context (from source)

| Symbol / Field | File | Comfort Relevance |
|---|---|---|
| `BossDef.r`, `BossDef.reach` | `bosses.ts` | Arena radius and hit-acceptance range are server-authoritative; a wider client FOV must not extend effective reach beyond `reach`. |
| `bossHp()` | `bosses.ts` | Health scaling uses `fighters` count (1–4) and `def.scale`; comfort settings must not alter the number of fighters reported. |
| `BossDef.flag` | `bosses.ts` | World flag written on kill; comfort toggles must never gate or delay flag writes. |
| `BossDef.rewards` | `bosses.ts` | Granted once per character per world; comfort options must not duplicate or skip reward grants. |

---

## 3  Camera Shake

### 3.1  Current state
Boss arenas define a centre (`x`, `z`) and radius `r` (e.g. `cookie`:
`r: 15`, `boe`: `r: 14`, `finlay`: `r: 16`).  Any camera-shake effect
triggered inside these arenas is purely visual.

### 3.2  **PROPOSAL — Shake Intensity Slider**
- Add a client-only `shakeIntensity` float (0.0–1.0, default 1.0) stored
  in local user preferences.
- Multiply every shake displacement by this value before applying to the
  camera transform.
- **Fairness check:** shake is cosmetic; the slider sends nothing to the
  server and cannot change `reach` or `bossHp()` outcomes.
- **Save check:** value lives in local prefs, not in the world save that
  carries `flag` and `rewards`.

### 3.3  Gap
- No data in `bosses.ts` describes per-boss shake profiles.  Primary lane
  must confirm whether shake events are emitted per-boss or globally.

---

## 4  Head-Bob

### 4.1  **PROPOSAL — Head-Bob Toggle / Amplitude**
- Add a client-only `headBobScale` float (0.0–1.0, default 1.0).
- Apply as a multiplier to vertical camera oscillation during movement.
- **Fairness check:** head-bob does not alter the player's collision
  capsule or the `reach` distance used by the server to accept hits
  (e.g. `grave_king`: `reach: 36`).
- **Save check:** no interaction with `BossDef.flag` or reward arrays.

### 4.2  Gap
- Mining actions (pickaxe swing) may have their own bob curve separate
  from locomotion.  The read-only data references mining rewards
  (`wpn_cookie_pick`, `wpn_soulbreaker_pick`) but does not expose a
  mining-animation path.  Primary lane must clarify whether a second
  bob channel exists.

---

## 5  Field-of-View

### 5.1  **PROPOSAL — FOV Override**
- Allow client FOV range 60°–110° (default engine value).
- **Fairness check:** `BossDef.reach` is the server-side gate for hit
  acceptance.  A wider FOV lets the player *see* more of the arena but
  cannot extend the server's `reach` sphere.  `bossHp()` is computed
  server-side from `fighters` count, unaffected by FOV.
- **Save check:** FOV is a display preference; it does not touch world
  flags (`flag: "cookie"`, `flag: "finlay"`, etc.) or reward lists.

### 5.2  Gap
- Arenas with small `r` (e.g. `bram`: `r: 10`) may expose visual
  clipping at extreme FOV values.  Primary lane should confirm near-plane
  behaviour inside tight arenas.

---

## 6  Multiplayer Fairness Summary

| Option | Client-only? | Affects `reach`? | Affects `bossHp()`? | Affects `rewards`/`flag`? |
|---|---|---|---|---|
| Shake slider | Yes | No | No | No |
| Head-bob scale | Yes | No | No | No |
| FOV override | Yes | No | No | No |

All three proposals are strictly client-side visual adjustments.

---

## 7  Save-Integrity Summary

- World saves carry per-boss `flag` strings and `rewards` arrays.
- Comfort settings are stored in local user preferences only.
- **No proposed option reads or writes save data.**

---

## 8  Acceptance Checks

- [ ] Primary lane confirms shake events are global (or provides per-boss
      profiles).
- [ ] Primary lane confirms mining-animation bob is a separate channel
      (or shares locomotion bob).
- [ ] Primary lane confirms near-plane clipping tolerance for FOV 60°–110°
      in small-radius arenas (`bram`, `boe`).
- [ ] Primary lane approves `shakeIntensity`, `headBobScale`, and FOV
      range as client-only prefs with no server sync.
- [ ] QA pass: enable each option at extremes during a 4-player
      `bossHp(def, 4)` fight and verify `flag` and `rewards` grant
      correctly.

---

## 9  Open Gaps (consolidated)

1. Per-boss shake profile data not present in `bosses.ts`.
2. Mining-animation bob channel undocumented in read-only source.
3. Near-plane / clipping behaviour in tight arenas at wide FOV unknown.
4. No accessibility metadata (e.g. vestibular-disorder presets) defined
   yet; consider bundling all three options into a single "Reduce Motion"
   toggle as a future **PROPOSAL**.

---

*Document is transfer-ready for the primary terrain-engine lane.*
