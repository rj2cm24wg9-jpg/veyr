# PROPOSAL — Telemetry Verification Checklist for Veyrmarch Held AWS Terrain Docs

**Status:** PROPOSAL
**Scope:** Telemetry events, privacy controls, opt-in mechanisms, terrain/mining metrics verification
**Supports:** Devin terrain work — AWS-lane held storyline documentation
**Constraint:** Existing IDs and saves must be preserved. No destructive migrations.

---

## 1. Telemetry Event Inventory

Verify every terrain-related telemetry event is registered, documented, and fires correctly.

| # | Event Name | Trigger Context | Payload Fields | Verified |
|---|-----------|----------------|---------------|----------|
| 1 | `terrain.chunk_loaded` | Chunk enters active radius | chunk_id, biome, timestamp | ☐ |
| 2 | `terrain.chunk_unloaded` | Chunk leaves active radius | chunk_id, duration_held_ms | ☐ |
| 3 | `terrain.generation_complete` | New terrain region finalized | region_id, seed_hash, gen_time_ms | ☐ |
| 4 | `terrain.mining_start` | Player initiates mining action | block_type, terrain_layer, player_id_hash | ☐ |
| 5 | `terrain.mining_complete` | Block fully mined | block_type, yield_qty, tool_tier, duration_ms | ☐ |
| 6 | `terrain.mining_cancelled` | Mining interrupted before completion | block_type, progress_pct, reason | ☐ |
| 7 | `terrain.deformation_applied` | Terrain mesh modified post-mine | region_id, delta_volume, deform_type | ☐ |
| 8 | `terrain.held_doc_sync` | AWS held doc synced for terrain state | doc_id, byte_size, sync_latency_ms | ☐ |
| 9 | `terrain.error_recovery` | Terrain pipeline recovers from fault | error_code, recovery_action, lost_chunks | ☐ |
| 10 | `terrain.metrics_flush` | Periodic aggregated metrics push | event_count, flush_interval_s, batch_id | ☐ |

---

## 2. Privacy and Opt-In Verification

| # | Requirement | Acceptance Criteria | Verified |
|---|------------|-------------------|----------|
| 2.1 | Opt-in gate exists | No telemetry fires until player explicitly opts in | ☐ |
| 2.2 | Opt-in persists across sessions | Preference stored in save data; survives restart | ☐ |
| 2.3 | Opt-out stops all emission | Toggling off halts queued and future events within one flush cycle | ☐ |
| 2.4 | Player IDs are hashed | Raw player IDs never appear in payloads; only salted hashes | ☐ |
| 2.5 | No PII in terrain payloads | Audit all payload fields — no IP, email, username, or device serial | ☐ |
| 2.6 | Consent state in held docs | AWS held doc records current consent version and timestamp | ☐ |
| 2.7 | Existing saves unaffected | Loading a pre-telemetry save defaults opt-in to OFF, no data loss | ☐ |
| 2.8 | Consent version migration | If consent schema changes, player is re-prompted; old consent not assumed | ☐ |

---

## 3. Terrain Metrics Accuracy

| # | Metric | Validation Method | Tolerance | Verified |
|---|--------|------------------|-----------|----------|
| 3.1 | Chunk load count per session | Compare event count vs runtime chunk manager log | Exact match | ☐ |
| 3.2 | Mining duration accuracy | Stopwatch test against `mining_complete.duration_ms` | ±50 ms | ☐ |
| 3.3 | Yield quantity correctness | Mine known block; compare payload yield to drop table | Exact match | ☐ |
| 3.4 | Deformation volume delta | Apply known deformation; verify `delta_volume` | ±0.5% | ☐ |
| 3.5 | Sync latency measurement | Inject artificial delay on held doc sync; verify reported latency | ±20 ms | ☐ |
| 3.6 | Flush interval regularity | Over 10 flush cycles, measure interval drift | ±500 ms | ☐ |
| 3.7 | Error recovery event fidelity | Force chunk fault; confirm error_code and recovery_action match | Exact match | ☐ |

---

## 4. AWS Held Doc Integration

| # | Check | Detail | Verified |
|---|-------|--------|----------|
| 4.1 | Held doc schema includes telemetry consent block | Field present, typed, versioned | ☐ |
| 4.2 | Terrain state doc preserves existing IDs | Load/save round-trip with telemetry enabled — diff IDs before/after | ☐ |
| 4.3 | Telemetry batch references held doc_id | Each `terrain.held_doc_sync` event traceable to a specific doc revision | ☐ |
| 4.4 | Offline queue drains on reconnect | Disconnect during play; reconnect; verify queued events reach AWS | ☐ |
| 4.5 | Doc conflict resolution safe | Simultaneous terrain writes do not corrupt telemetry consent state | ☐ |

---

## 5. Boss-Order Integrity (15-Boss Sequence, Stevie Final)

If telemetry events track boss encounters on terrain, the strict order must hold:

| Boss # | Boss Name | Terrain Telemetry Tag | Order Enforced | Verified |
|--------|----------|----------------------|---------------|----------|
| 1 | Boss 1 | `boss.encounter.01` | ☐ | ☐ |
| 2 | Boss 2 | `boss.encounter.02` | ☐ | ☐ |
| 3 | Boss 3 | `boss.encounter.03` | ☐ | ☐ |
| 4 | Boss 4 | `boss.encounter.04` | ☐ | ☐ |
| 5 | Boss 5 | `boss.encounter.05` | ☐ | ☐ |
| 6 | Boss 6 | `boss.encounter.06` | ☐ | ☐ |
| 7 | Boss 7 | `boss.encounter.07` | ☐ | ☐ |
| 8 | Boss 8 | `boss.encounter.08` | ☐ | ☐ |
| 9 | Boss 9 | `boss.encounter.09` | ☐ | ☐ |
| 10 | Boss 10 | `boss.encounter.10` | ☐ | ☐ |
| 11 | Boss 11 | `boss.encounter.11` | ☐ | ☐ |
| 12 | Boss 12 | `boss.encounter.12` | ☐ | ☐ |
| 13 | Boss 13 | `boss.encounter.13` | ☐ | ☐ |
| 14 | Boss 14 | `boss.encounter.14` | ☐ | ☐ |
| 15 | Stevie | `boss.encounter.15.final` | ☐ | ☐ |

**Acceptance:** Telemetry must reject or flag any boss encounter event that arrives out of sequence. Stevie (`boss.encounter.15.final`) must only fire after all 14 predecessors are recorded for that save.

---

## 6. Global Acceptance Criteria

- [ ] All events in Section 1 fire exactly once per trigger with correct payloads.
- [ ] Zero telemetry emitted when opt-in is OFF.
- [ ] No existing save IDs mutated by telemetry integration.
- [ ] AWS held doc round-trip preserves full terrain and consent state.
- [ ] Metrics in Section 3 pass within stated tolerances across three independent test runs.
- [ ] Boss sequence telemetry enforces strict 15-boss order with Stevie final.
- [ ] Offline-to-online transition drains queued events without duplication or loss.
- [ ] Devin terrain work branches pass all checks before merge.

---

*End of proposal. All items require sign-off before implementation proceeds.*
