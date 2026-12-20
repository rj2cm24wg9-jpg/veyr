# P03 · Hands and equipment prep

Order 26 · Astra · 20 Dec 2026 · main `f74a89b` · branch only

**Decision for review.** Start with one visible pick strike per accepted mining action. Preserve the gameplay action and its existing hit window. Resolve the observer presentation separately. Do not infer mining from an equipped pick alone. The current peer can look like it is chopping three times for one local strike.

## What the baseline can demonstrate

P02 and W02 remain dependencies. No general solid-rock target or face-normal contract was identified on this base. The repeatable stone seam is the closest timed interaction. Stone and copper seams are proxies for animation testing only. Two other interactions would give misleading results.

- In `web/src/game/Game.ts:2801`, `breakVein` checks the best carried pick via `toolTier`, records a solo codex flag and grants loot immediately. This ore wall has no timed swing or multiplayer observer.
- At lines 3591–3605 ordinary gathering and tree chopping share `gather` and the mine marker. Reviving uses the same action with a different marker. A character can hold a pick during these actions.

### One seam strike traced through the game

All paths below are relative to `web/src/game`. Line numbers refer to the base.

1. `Game.ts:3571–3589` checks mining support, idle state, busy flag, remaining hits, equipped moveset and tier via `data/mining.ts#seamDamage`. It faces the node, starts `gather` for 0.70 s and sets `miningSwing` and `pendingGather`. `startAction` at 4192 clears previous targets and increments the action counter.
2. `engine/anim/markers.ts#hitWindow` supplies `gather.mine` at 0.45 by default, or 315 ms. The hit guard at `Game.ts:6097` runs `finishGather` once and clears the target. `strikeSeam` at 3621 rechecks zone, reach and busy state, plays local effects, then sends `vm_mine` with a retry key after heartbeat. Sparks alone cannot prove acceptance. Check remaining hits. Completion at 6122 returns to idle. A new action resets the mining flag, so qualify any outgoing hint with the active action.
3. At 5557–5558, `FirstPerson.equip/pose` borrows held models and uses elapsed seconds divided by duration. The right grip lifts, moves forward and inward at contact, then recovers. The left hand has no pick-specific second grip. Drawing at 596 clears depth for the overlay, so the head crossing a projected rock edge cannot establish physical contact.
4. Local third person at 6237–6248 substitutes `heavy` for presentation and supplies normalized progress and `strikeAt`. Procedural `rig.ts#poseHuman` uses `swingKeys`. `models.ts#poseAdventurer` scrubs the two-hand chop from 0.2 to 0.8 without reading the marker. At 45% it samples 47% of the clip. Actual head contact needs frame inspection.
5. `Game.ts:7578 netState` sends raw `a=gather`, normalized `at`, `du`, `ac`, weapon `w`, shield `sh` and armour `ar`. No mining discriminator or hit marker travels. `play/remote.ts:152–171,243–253` seeds progress on counter/action change and advances by dt/du. Its pose lacks strike timing and family style. Gear is reattached on async actor replacement and armour rebuild. Check both hand sockets after a late load.

## Family and action coverage

These are code routes, not visual approvals. In the table **G** means generic armed gather or hammer. Procedural G cycles twice, Adventurer repeats `1H_Melee_Attack_Chop` three times and Meshy repeats `Right_Hand_Sword_Slash` three times. **M** means the generic melee path chosen by action and armed state. Meshy uses its own slash/combo set. Local third person can use Adventurer or procedural posing. Remote can additionally use Meshy. Only an eligible equipped pick passes the seam gate.

| Family | Action | First person | Local third person | Remote third person | Next check |
|---|---|---|---|---|---|
| Pick, all tiers | Mine seam | One tool cut | Heavy, procedural or two-hand chop | G | Single contact, grip and recovery |
| Pick | Ordinary gather / revive | Tool cut even without mining | G | G | Separate reach from strike |
| Axe | Tree chop / loose gather | Same tool cut for both | G | G | Lateral chop versus pickup |
| Fists | Gather / light | Left reach / alternating punch | G unarmed variant on procedural rig / punches | Generic gather / rig-specific attack | Open-hand pickup |
| Dagger, spear | Light / heavy | Thrust-like cut | M | M | Separate short stab and long reach |
| Sword | Light chain / heavy | Arc, reversed second cut / overhead | M | M | Preserve current reference |
| Mace, greatsword | Light / heavy | Shared blade path | M | M | Weight and support hand |
| Hammer action | Work / craft | Swing for non-bow | G | G | Distinguish work from repeated mining |
| Bow | Hold / shoot | Left bow, pull and arrow | Procedural bow style or generic actor action | No style in pose packet | Verify draw, release and handedness |
| Staff | Cast | Forward cast | Procedural style or spell shoot | Generic cast, Meshy bow-like clip | Dedicated casting motion |
| Shield offhand | Block / parry | Brace and parry offset | Block when idle | Block bit, rig-dependent | Stow or retain during two-hand use |
| Empty family | No main weapon definition | No distinct family motion | No dedicated clip | No dedicated clip | Keep separate from fists |

`play/weapons.ts#weaponModel` routes stone, copper and cookie picks through explicit models and other picks through the family path. Different head offsets make one universal contact point risky. Check a short and long haft before extending the family. `engine/firstPerson.ts:249–289` also lowers the hands on hurt/dodge and suppresses sway under reduced motion.

## Proposed handoff

- **Devin, target and replication.** Confirm the P02 input and W02 collision surface, including face point, normal, zone, reach and cancellation semantics. At `Game.ts#gather` and the future solid-rock entry, capture presentation intent independently of `pendingGather` so recovery survives impact. Keep authority, strike IDs and rewards unchanged. Extend `netState` and `play/remote.ts#NetPlayer` with an optional cosmetic hint. Check transport validation and old clients before rollout. In `RemotePlayer.apply/update` preserve the action counter, use normalized progress once, ignore stale hints on interruption and never let a visual event grant an item.
- **Claude, pose and sockets.** Resolve the hint at pose selection only. Reuse the local procedural heavy path with the mine marker first. For Adventurer verify the two-hand chop with the fitted tool. Meshy heavy currently selects `Double_Combo_Attack`, so a blind heavy substitution cannot guarantee one strike. Inspect a compatible single overhead motion on its own rig before enabling it. Keep the existing generic fallback for older packets. Inspect `RemotePlayer.gear`, `FirstPerson.equip/pose` and late model swaps for detached or duplicated tools.
- **Order.** Pick first, then separate axe chop from loose pickup, then work hammer and reach. Defer combat-family polish. Decide whether the shield stays visible and whether ordinary gather should use a free hand. No runtime contract is introduced by this prep.

### Acceptance once both dependencies land

Use two real clients in one zone. Record idle, lift, contact, recovery and interrupt from the miner's eye, local chase camera and observer. Repeat on desktop and touch with the same target and a low-tier refusal. Test lost reach, swap before contact, rapid repeated strikes, duplicate packets, late join and delayed model load. Require one visible impact per accepted action and one authoritative damage result. A refusal or pre-hit cancellation must cause none. Check that camera toggles preserve progress, the pick stays seated, the head meets the selected face and the HUD remains readable. Compare against empty-hand gathering and revive while carrying a pick.

## Reproduction and limits

### Fix the remote attachment before judging new clips

The desktop and touch observer fixtures show the green archer extending an empty hand. The large pick on the right belongs to the observing player. The game hook `Game.ts:9051 ghost` injects a real `RemotePlayer` with `w=wpn_stone_pick`, shield enabled, `a=gather`, `at=0.5` and very long duration. It tests presentation at one phase, without network delivery or a second player.

The name-only test reads the shipped archer's GLB node hierarchy and passes it through Three.js r186 GLTFLoader and `makeMeshyPlayer`. Both current hand bindings report **false**. The raw names `mixamorig:RightHand` and `mixamorig:LeftHand` survive in userData, while the loaded names are `mixamorigRightHand` and `mixamorigLeftHand`. There are no KayKit hand slots on this rig. `engine/models.ts:715–716` queries the raw names. On a successful Meshy swap, `play/remote.ts:102–142` hides the procedural rig's children, then gear can fall back to sockets on that hidden rig. These paths are unchanged from main.

**Claude first step:** resolve each original name and its `PropertyBinding.sanitizeNodeName` variant on the cloned actor before falling back. Check visibility through the full parent chain, actual world scale and local grip axes after load, armour change and weapon swap. The prototype proves the alternate lookup reaches both intended nodes. It does not fix the running actor or prove the tool is fitted. Add production assertions for both sockets when implementing. Keep rig-specific animation work separate.

### Local evidence

Run from `web/` with Node 24.22.3.

```sh
node --experimental-strip-types --test src/game/engine/{firstPerson,p03-hands-equipment-prep,anim/markers,procedural-locomotion,meshy21.assets}.test.ts src/game/data/mining.test.ts
node_modules/.bin/tsc --noEmit
npm run mp:build
node_modules/.bin/vite preview --outDir scripts/mp/.build/test --host 127.0.0.1 --port 4183
```

TypeScript and the MP build passed. 40 tests passed, zero failed or skipped, including eight P03 cases. The fixture tests grip transforms at three aspect ratios, family classification, prototype observer transitions, procedural arm divergence, loader names and repeated clip phase. A passing characterization test means the discrepancy was reproduced. The MP test bundle was served locally only.

**Capture procedure.** Playwright 1.62.1, Chromium 156.0.8078.79, SwiftShader. Used a temporary stdin variant of `scripts/perspective-check.mjs` with `--stepped --url http://127.0.0.1:4183 --out /workspace/P03`. Reused its single-player entry and mining setup, controlled the clock at 60 Hz and enabled full renders for screenshots. Equip the stone pick at level 10, load the mine, face `seam_mine_copper_0` at pitch 0.29, capture idle, press E, advance 15 ticks plus three screenshot ticks, capture again, advance 35 ticks and repeat after V. Inspect remaining hits in `__veyr.mining()`. For remote inspection call `__veyr.ghost` with the same weapon and gather. The phone run used touch emulation and keyboard actions. It does not verify physical touchscreen input.

| Local output under `/workspace/P03/` | Inspected observations |
|---|---|
| `desktop/` 1180 × 664 | First-person right arm moves inward and the head passes below the reticle. Left hand remains open. Chase view shows the pick raised at the sample. A single still cannot prove a timed surface hit. |
| `mobile/` 844 × 390 | The gold mining prompt covers part of the striking hand and haft. The idle tool crosses the hotbar. Chase view keeps the avatar visible to the left of the prompt. Flag for HUD review without changing layout here. |
| Both directories | `eye-idle.png`, `eye-strike.png`, `third-idle.png`, `third-strike.png` and `ghost.png`. Both copper runs reported gather and remaining hits 4 → 3 → 2. The copper observer frames were taken outdoors. |
| `stone/desktop/` and `stone/` (touch) | Same five filenames for `seam_mine_stone_0`. Both runs went 3 → 2 → 1 hits remaining. The raised pick in chase view contrasts with the extended eye-view arm near the marker. The mobile prompt overlaps the grip again. A deed banner also crosses the mobile idle sample. The observer on the mine tracks extends an empty hand on both screens. |

For stone, replace the copper ID in the setup, stand at offsets (+2.3, −1.1) in (x, z), and face the node. Spawn the observer fixture two units east of that position facing back toward the seam, then move the camera player to the track for a side view. `ghost` faces relative to the viewer and does not acquire a target. Its pose alone cannot verify aim, packet timing or a live peer mining. The mobile copper run logged an AudioContext device/renderer warning. It completed all five frames and two strikes. No sound assessment was made.

Existing game content only. Source for the socket audit is `web/public/models/shared_player_archer_a.glb`, listed in `Docs/art/ASSET_REGISTER.csv` as Meshy Community, CC BY 4.0. Model created with Meshy – CC BY 4.0 License. Only the in-game model and its node metadata were inspected. No asset sourcing, derivative model, raw animation export, public upload or spending. No new graphics toolchain or Drive access is claimed.
