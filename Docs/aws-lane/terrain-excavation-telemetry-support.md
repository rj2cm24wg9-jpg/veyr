# PROPOSAL — Excavation Telemetry Events & Balance Metrics

| Field       | Value                                      |
|-------------|--------------------------------------------|
| **Status**  | PROPOSAL — not yet approved or implemented |
| **Lane**    | Devin implementation lane (AWS)            |
| **Domain**  | Dark-medieval browser RPG — destructible terrain, mining & caves |
| **Created** | 2026-12-20                                 |

---

## 1  Purpose

The game's core loop lets players dig through destructible terrain, mine
resources in procedural cave networks, and wear down tools over time.  Today we
have no server-side visibility into how those systems behave at scale.

This document proposes a set of **excavation telemetry events** and
**balance metrics** that will let the design and engineering teams:

- Detect exploits (e.g. abnormal dig-rate spikes or depth rushing).
- Tune material-yield tables and tool-durability curves with real data.
- Monitor session-level excavation patterns without exposing individual
  player identity.

All data collection must follow **privacy-safe aggregation** principles:
no personally-identifiable information (PII) is stored, and raw events are
retained only long enough to feed aggregate roll-ups.

---

## 2  Proposal Details

### 2.1  Telemetry Events

Each event is emitted by the game client or authoritative server tick and
written to the ingestion pipeline.

| Event Name                  | Trigger                                    | Key Payload Fields |
|-----------------------------|--------------------------------------------|---------------------|
| `excavation.dig_action`     | Player completes one dig strike            | `session_hash`, `tool_type`, `material_id`, `block_depth`, `timestamp` |
| `excavation.block_destroyed`| A terrain block reaches zero HP            | `session_hash`, `material_id`, `block_depth`, `yield_items[]`, `tool_type` |
| `excavation.tool_wear_tick` | Tool durability decreases                  | `session_hash`, `tool_type`, `durability_before`, `durability_after`, `material_id` |
| `excavation.tool_broken`    | Tool durability reaches zero               | `session_hash`, `tool_type`, `total_blocks_mined`, `deepest_depth` |
| `excavation.cave_entered`   | Player crosses a cave boundary             | `session_hash`, `cave_biome`, `entry_depth` |
| `excavation.session_summary`| Emitted on session end or every 5 minutes  | `session_hash`, `total_digs`, `avg_dig_rate`, `max_depth`, `materials_yielded{}`, `tools_broken_count` |

> **Privacy note:** `session_hash` is a non-reversible, per-session token.
> It cannot be joined back to a player account after the raw-event TTL
> expires (see §2.3).

### 2.2  Derived Balance Metrics (Aggregate Roll-ups)

These metrics are computed from raw events on a **15-minute tumbling window**
and stored in the analytics warehouse.

| Metric                        | Aggregation              | Purpose |
|-------------------------------|--------------------------|---------|
| `dig_rate_p50` / `dig_rate_p95` | Percentiles per tool type | Spot automation or unintended speed buffs |
| `depth_distribution`          | Histogram (1-block buckets) | Verify intended depth curve |
| `material_yield_per_depth`    | Mean yield per material per depth band | Tune loot tables |
| `tool_lifespan_blocks`        | Mean / stddev per tool type | Balance durability costs |
| `tool_break_depth`            | Mean depth at tool break  | Ensure tool tiers match content tiers |
| `cave_entry_rate`             | Count per 15-min window   | Monitor cave discovery pacing |
| `yield_entropy`               | Shannon entropy of yield distribution | Detect degenerate single-material farming |

### 2.3  Privacy-Safe Aggregation Rules

1. **No PII in events.** Player IDs, IP addresses, and device fingerprints
   must never appear in excavation telemetry payloads.
2. **Session hash rotation.** A new `session_hash` is generated each login;
   it is not linkable across sessions.
3. **Raw event TTL.** Raw events are deleted after **48 hours**.  Only
   pre-aggregated metrics persist beyond that window.
4. **k-anonymity guard.** Any aggregate bucket containing fewer than *k = 20*
   distinct session hashes is suppressed before export to dashboards.
5. **No geolocation enrichment.** Events must not be joined with geo-IP or
   locale data at any pipeline stage.

### 2.4  Ingestion & Storage Sketch

- Events are sent over the existing WebSocket channel as a lightweight JSON
  sidecar and buffered in a Kinesis Data Stream.
- A Lambda consumer writes raw events to S3 (Parquet, 48-h lifecycle).
- A scheduled Glue job computes the §2.2 roll-ups into a DynamoDB metrics
  table consumed by internal dashboards.

> Implementation details (stream names, IAM roles, table schemas) are
> **out of scope** for this proposal and will be defined during the
> implementation phase.

---

## 3  Acceptance Tests

These criteria must pass before the feature is considered complete.

| #  | Test | Pass Condition |
|----|------|----------------|
| A1 | Emit `dig_action` event on every valid dig strike in a test session | Event appears in raw store within 5 s |
| A2 | `session_hash` differs across two logins by the same test account | Hashes are not equal |
| A3 | Raw events older than 48 h are not queryable in S3 | Query returns zero rows |
| A4 | Aggregate bucket with < 20 sessions is suppressed | Dashboard query returns NULL for that bucket |
| A5 | `dig_rate_p95` metric updates within one 15-min window after load test | Metric timestamp is within expected window |
| A6 | `tool_broken` event payload contains correct `total_blocks_mined` | Value matches server-side block counter |
| A7 | No event payload contains player ID, IP, or device fingerprint | Automated PII scan of sample batch finds zero matches |
| A8 | `material_yield_per_depth` reflects a designer-changed loot table within two aggregation windows | Metric mean shifts in expected direction |

---

## 4  Risks & Open Questions

| #  | Item | Notes |
|----|------|-------|
| R1 | **Event volume at scale.** High dig-rate players may generate hundreds of events per minute. Do we need client-side pre-aggregation or sampling? | Needs load-test data to decide. |
| R2 | **Clock skew.** Client timestamps may drift. Should the server re-stamp events on receipt? | Leaning yes; adds slight latency. |
| R3 | **Tool-wear authority.** If durability is computed client-side, telemetry can be spoofed. Confirm server is authoritative before relying on `tool_wear_tick`. | Blocked on server-authority audit. |
| R4 | **Dashboard access control.** Who may view excavation dashboards? Design, engineering, or also production support? | Needs product-owner decision. |
| R5 | **Retroactive aggregation.** If roll-up logic changes, can we replay from raw events within the 48-h window, or do we need a longer cold-storage tier? | Cost vs. utility trade-off TBD. |
| R6 | **Cave biome taxonomy.** `cave_biome` enum does not exist yet. This proposal assumes it will be defined by the world-gen team before implementation begins. | Dependency on world-gen lane. |
| R7 | **Yield entropy threshold.** What entropy value signals degenerate farming? Requires designer input to set alert thresholds. | Open design question. |

---

*End of proposal.*
