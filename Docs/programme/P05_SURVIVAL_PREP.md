# P05 · Survival prep

[Tracker order 28](https://app.notion.com/p/43c9e6f3587b81b695ecc3e9ecdd8b7b) · Astra · main `f74a89b7f826fc4d5ef77f038c3d61a78fc218ea`

**Finding.** On main, one successful call takes one serving. Two identical calls with stock remaining take two servings. A stack UID cannot distinguish a lost acknowledgement from an intentional second meal. The [test-only prototype](../../web/src/game/play/p05-survival-prep.test.ts) stores the action receipt, hunger and inventory mutation together. It validates one charge after a compressed PGlite dump, reopen, new session and retry. No gameplay, production schema or asset changes.

## Current behaviour and gaps

Paths are relative to web. The game loop was audited in source. The tests call the pure hunger rules, raw food helper and local realm SQL directly.

| Area | Evidence on pinned main | Gap or risk |
|---|---|---|
| Sprint | src/game/Game.ts 6138–6156 allows full movement input without lock-on or the sprint binding. Moving combat sprint costs 11 stamina/s times the Wayfarer discount. The gate is strictly above 5. Road travel outside combat is free. Riding has separate gallop logic. | An empty road cannot demonstrate exhaustion. Holding sprint can restart just above 5. No distinct sprint exhaustion state or recovery message found. |
| Recovery | Game.ts 6056, 6210–6214 decrements the timer and restores 32/s or 10/s when blocking after a 0.4 s sprint delay. Houndhide, modifiers, talents and hunger scale this. src/game/data/progression.ts 54–57 starts stamina at 100 and adds 3 per level. | Full sprint input without movement can suppress regeneration in combat. Check both stick and keyboard. Entry initializes full stamina (Game.ts 8951), so reload can bypass fatigue. |
| Rest and sleep | Game.ts 3205–3226 fills HP, stamina and mana and announces rest before the online reply. server/schema.sql 1280–1305 verifies membership and bedroll proximity. HP heals even when another player prevents a time skip. Alone, night advances to 6.6 and day by two hours. | The bedroll catch discards errors. A failed rest can look successful. Distinguish recovery from advancing shared time. Replaying an unkeyed daytime sleep can advance time again. |
| Other rest | Game.ts 3458–3466, 3899–3916 and src/net/homestead-save.ts 102–104 distinguish setting a home respawn, warming at a fire and shrine recovery. Fire grants up to 24 HP outside combat with a 12 s cooldown. | Keep these actions distinct in the prompt. No food debit or free hunger refill on rest. |
| Hunger | src/game/systems/hunger.ts 9–68 and Game.ts 5311–5337, 6214. Start 80/100, lose 2.5/min while playing or 4/min in combat. At 75/40/15/0, stamina multipliers are 1.1/1/0.85/0.7. Starvation stops passive healing and drains 0.5 HP/s down to ceil(25% max HP). | Existing hunger warnings fire on worse transitions. The meter alone does not explain slower stamina recovery. Avoid adding another sprint hunger tax without playtests. |
| Cooking | src/game/data/items.ts 348–350, 430–445 and systems/hunger.ts 79–114. Roast restores 28 hunger versus 6 from raw meat. Bone Broth, Herbed Meat Skewer, Smoked Jerky and Marrow Pie heal but lack hunger entries. | Decide whether these four dishes should nourish. They currently follow healing-only rules, so full HP can prevent their use while hungry. Cooking and consuming are separate costs. |
| Eating | Game.ts 5340–5410, src/net/food-save.ts 11–17 and server/schema.sql 1639–1661. Raw/gathered food uses a locked solo take. Realm users must cook first. A cooked meal can heal when full and hurt. At 99.5 hunger or higher without useful healing, planEat refuses. | The raw busy flag covers an in-flight click only. Cooked food uses optimistic local inventory and HP. Hunger follows success. vm_use resolves a UID then takes by definition. A future exact-stack contract needs verification with multiple matching stacks. |
| Save and retry | Game.ts 5311–5337, 8859 saves codex.hu to tenths, periodically at 30 s and on eating. src/game/data/codex.ts 201–224 uses local storage and a save sink. src/net/solo.ts 31–32, 296, 313–342, 360–397 and solo-save.ts 1–14 describe queued snapshots and retries. | Food is outside the mandatory persistence list. Independent meter and inventory writes can diverge on interruption. Retrying a snapshot is distinct from submitting a second use request. No action UUID exists on either current food path. |
| Death | Game.ts 5082–5099 restores HP, stamina and mana and raises hunger to at least 50. The peer revive branch at 7753–7759 restores 40% HP with a hunger floor. server/schema.sql 2671–2686 resets position and health and increments deaths. | Guard delayed meal responses across life changes. Respawn, revive and rest need separate tests. Never reapply a historical heal or set hunger back to the receipt value. |
| HUD | src/App.tsx 682–685, 912, 1056 shows ST, FD, hunger label and numeric detail. Game.ts 4353, 4941 and 7000 has attack, guard and roll feedback. | Add one exhaustion cue, recovery readiness and truthful pending, refusal and confirmation feedback. Verify actual legibility and screen-reader announcements in the implementation. |

## Proposed rules for review

These are trial values and integration choices, pending Charlie's review and playtesting.

1. Keep free travel, existing combat drain and hunger modifiers. On reaching 5 or less from combat sprint, return to walking and signal exhaustion once. Wait 0.4 s before recovering. While the input remains held, resume only after 25% of maximum stamina. Show readiness once. Allow recovery without movement. Preserve fatigue across a quick reconnect using a saved meter and remaining cooldown. Clamp to current maximum. The prototype exercises baseline level 1 without gear or Wayfarer.
2. Rest restores stamina and clears exhaustion only on accepted recovery. A shared clock that stays put is a successful rest. Keep hunger unchanged. On refusal leave state intact. For an accepted sleep that changes time, use a separate action identity so a retry cannot skip another interval.
3. Persist a UUID and immutable request before sending. Scope receipts by character and action UUID. Bind operation, definition, stack UID and life generation. Authenticate the owner before receipt lookup. On reconnect retry with fresh credentials and the original action. Return the first result on a match and reject changed payloads. A deliberate second serving gets a new UUID.
4. Lock character and validate life, item, mode, available count and planEat using trusted state. Commit one debit, authoritative heal, hunger and receipt atomically. Never grant food for a refused or interrupted transaction. Use the durable survival row as authority and mirror the codex by version. Resolve pending actions after reload without reapplying effects or duplicating notices. Validate world membership and session for realm actions. Reject raw use outside solo.
5. Reject new eating while dead. Change life generation on respawn and invalidate unpaid older intents. Keep paid receipts readable without granting another heal. Preserve the 50 hunger floor and higher saved hunger. Review revive semantics independently.

## Evidence and limits

From web with Node 24.22.3 and TypeScript 5.9.3

- `node --test src/game/play/p05-survival-prep.test.ts` passed 9/9 across three main characterizations and six proposal cases.
- `node --test src/game/systems/hunger.test.ts src/net/food-save.test.ts src/net/solo-save.test.ts src/game/rules.test.ts server/survival-cook.test.mjs server/survival-hunt.test.mjs server/rpc.test.mjs` passed 223/223.
- `node_modules/.bin/tsc --noEmit` passed for the project including the new test.

The movement fixture checks 30, 60 and 120 Hz. An initial timing assertion started the delay at nine seconds, after exhaustion had already begun. It now measures from the actual transition and checks that transition against (100 − 5) / 11 seconds within one frame. A fixture-only TypeScript diagnostic concerned the UUID type of an invalid secret. The negative case now supplies another UUID.

The proposed loop goes from 20 hunger through nine seconds of combat to 19.4, rests and eats a roast to reach 47.4. Both roast and raw meat retain two of three servings after retry. The fixture also tests a last-unit race, changed requests, full refusal, rollback after healing and delayed requests across death. Test-only tables live in an isolated in-memory database to survive the gzip round trip. PGlite serializes submissions. A serialized pending request models client persistence. No IndexedDB crash, network reconnect, live realm, independent connection race, actual HUD, or browser gameplay was verified.

## Proposed implementation order

1. Extract movement transitions from Game.ts and compare against existing rates. Add sprint feedback and accepted-rest handling with regression tests for attacks, blocking, mounts and pause.
2. Agree the four food classifications, meter authority, per-life identity and offline recovery rules. Design an additive migration with a versioned legacy codex import. Obtain explicit approval before any live migration.
3. Implement atomic eat and sleep operations, persistent pending IDs, reconnect reconciliation and failure feedback. Verify against two independent database connections and an interrupted solo save.
4. Run the playtest below before tuning rates. Compare time to first warning, time walking before recovery and servings per ordinary route. Keep early travel accessible.

## Playwright and DevTools verification plan

Repeat in first and third person on desktop keyboard/mouse and a touch-sized mobile viewport. Confirm on a physical phone before signing off touch controls. Record build SHA, resolution, input, character level, perks, starting stock and gameplay time.

- Compare open-road sprint against combat sprint. Hold the keyboard binding or fully deflect the stick, then stop, block and release. Capture stamina, cooldown, state transitions and one cue per crossing. Check for flicker, overlap, clipped labels, non-colour cues and audio alternatives.
- Rest alone by day and night, then with a second browser context present. Test an out-of-range rejection, shrine, fire and home bed. Check HP, stamina, mana, hunger and shared clock independently.
- Cook at the correct station and repeat away from it. Record ingredients separately from servings. Eat from a stack of three, interrupt the response after commit, reload and reconnect. In DevTools compare action IDs, receipt, bag, HP, hunger, IndexedDB snapshot and codex. Expect two servings left and one confirmation. Repeat raw in solo, denied raw in realm, full, injured, empty and last-serving races.
- Delay a response across death, respawn and revive. Simulate a failed save and retry. Verify no extra cost, no stale healing, no negative stack, and no false success. Capture screenshots of visible states and redacted network traces for each failure.
