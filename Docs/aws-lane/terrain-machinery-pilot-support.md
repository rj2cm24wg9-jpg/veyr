# Terrain Machinery Pilot — Support Document

**PROPOSAL** · Veyrmarch Terrain-First Queue · AWS Lane

---

## 1. Purpose

Define the late-game excavation-machinery subsystem so Devin can integrate it
into the existing terrain-edit pipeline. Machinery lets veteran players reshape
terrain at scale — digging quarries, carving tunnels, levelling fortification
sites — while staying bounded by fuel economics, automation limits, and
anti-duplication rules that protect world integrity.

This document does **not** design the core terrain engine; it supplies the
constraints, data shapes, and acceptance criteria the machinery layer must
respect.

---

## 2. Scope

### In Scope

- Machinery entity definitions (excavator, bore-drill, stone-saw, hoist-crane).
- Power / fuel model and consumption curves.
- Automation-limit rules (max queued operations, cooldowns).
- Terrain-edit throughput caps per tick and per calendar day.
- Anti-duplication safeguards for extracted material.
- Server-authoritative validation hooks Devin will call.

### Out of Scope

- Core voxel/tile terrain representation (owned by terrain-engine).
- Player progression unlock trees (owned by RPG-systems lane).
- Visual/audio asset production.
- PvP balance tuning beyond what directly touches throughput caps.

---

## 3. Machinery Entities

| Machine | Unlock Tier | Primary Action | Base Fuel/Tick |
|--------------|-------------|--------------------------|----------------|
| Excavator | T3 | Bulk soil/clay removal | 4 |
| Bore-Drill | T4 | Deep-stone tunnelling | 7 |
| Stone-Saw | T4 | Precision block cutting | 5 |
| Hoist-Crane | T5 | Vertical material transit | 6 |

Each machine occupies a terrain cell and claims a **work radius** (3×3 for
Excavator, 1×1 for Bore-Drill, etc.). Only one machine may claim a given cell.

---

## 4. Power / Fuel Model

- Fuel unit: **Blackite** (refined coal analogue, dark-medieval flavour).
- Each machine burns `base_fuel * depth_modifier` per server tick (1 tick = 6 s).
- `depth_modifier` = `1 + 0.15 * layers_below_surface` (capped at 3.0×).
- A machine with zero fuel enters **stalled** state; no terrain edits process.
- Fuel is consumed server-side *before* the edit is applied — never after.

---

## 5. Automation Limits

- Max **queued operations** per machine: 8.
- Max **concurrent active machines** per player: 3 (T3–T4) or 4 (T5).
- Global per-player **operation cooldown**: 2 ticks between successive queue
  submissions to prevent script-spam.
- Queued operations expire after 200 ticks if not reached; fuel is refunded
  minus a 10 % decay fee.

---

## 6. Terrain-Edit Throughput Caps

| Constraint | Limit |
|----------------------------------|-------------------------------|
| Edits per machine per tick | 1 |
| Edits per player per tick | 3 (sum of all machines) |
| Edits per player per 24 h | 1 200 |
| Edits per chunk per tick (global)| 5 (all players combined) |

The server must reject any edit that would exceed these caps and return a
retry-after hint to the client.

---

## 7. Anti-Duplication Safeguards

1. **Single-source ledger**: every extracted material unit gets a unique
   `extract_id` (UUIDv7) written to the material-ledger table at edit time.
2. **Atomic edit-and-grant**: terrain removal and inventory grant happen inside
   one transaction; partial failure rolls back both.
3. **Idempotency key**: each queued operation carries a client-generated
   idempotency token; the server deduplicates within a 10-minute window.
4. **Audit sweep**: a background job (every 60 s) flags any `extract_id`
   appearing more than once and quarantines the duplicates.

---

## 8. Acceptance Checks

- [ ] A machine with zero Blackite cannot produce a terrain edit.
- [ ] Fuel is deducted before the terrain mutation commits.
- [ ] Exceeding per-tick player cap returns error + retry-after.
- [ ] Exceeding 24 h rolling cap locks further edits until window rolls.
- [ ] Two machines cannot claim overlapping work-radius cells.
- [ ] Duplicate `extract_id` in ledger triggers quarantine within 120 s.
- [ ] Idempotent resubmission of the same operation does not double-grant.
- [ ] Queue expiry refunds 90 % fuel and logs the decay fee.
- [ ] `depth_modifier` never exceeds 3.0× regardless of depth.
- [ ] Concurrent-machine limit respects player tier at time of activation.

---

## 9. Risks

| Risk | Likelihood | Impact | Mitigation |
|--------------------------------------|------------|--------|--------------------------------------|
| Throughput caps feel too restrictive | Medium | Medium | Expose caps as server config; tune after playtest. |
| Ledger table hot-path under load | Medium | High | Partition by chunk; index on extract_id. |
| Fuel refund exploit via intentional expiry | Low | Medium | 10 % decay fee; flag accounts with >20 expiries/day. |
| Race condition on overlapping claims | Medium | High | Row-level lock on cell claim; retry with backoff. |

---

## 10. Handoff Notes for Devin Session

1. **Entry point**: machinery operations feed into the terrain-edit queue the
   engine already exposes — do not create a parallel write path.
2. **Validation order**: auth → tier check → fuel check → cap check →
   claim check → enqueue. Short-circuit on first failure.
3. **Database**: material-ledger rows should live in the same database as
   terrain state to allow single-transaction atomicity.
4. **Config surface**: all numeric caps (fuel rates, queue sizes, cooldowns,
   throughput limits) must be server-config driven, not hard-coded.
5. **Logging**: every rejected edit should emit a structured log event with
   reason code so we can tune caps post-launch.
6. **Testing**: unit tests for each acceptance check above; integration test
   for the atomic edit-and-grant path using a rolled-back transaction.

---

*End of proposal.*
