# V03 remainder audit — A3

Baseline: `cb866a3` (PR #158). Sources: [command centre](https://app.notion.com/p/43b9e6f3587b8110877afa6634dd9f60), [spec 01](https://app.notion.com/p/43b9e6f3587b81839ff9dfd43dae776e), and [approved decisions, Round 5](https://app.notion.com/p/43b9e6f3587b81cd8dc9d69e1328f62d). P01–P03 are proposed breakdowns, not extra requirements. V03 follows V01 artwork and V02 stability, with both cameras and legacy saves to be verified before closing the work package.

| Spec item | At baseline | Evidence |
| --- | --- | --- |
| Both cameras, desktop and touch | Exists | Rebindable `V` in `web/src/game/bindings.ts:18`, in-play toggle in `web/src/game/Game.ts:6855`, touch eye and drag-look in `web/src/ui/Controls.tsx:110–117,172–175`. Safe-area offsets in `web/src/styles.css:4119–4137`. |
| View preferences; FOV, sensitivity and optional bob | Exists for first person | Device-level `veyrmarch.view` persists mode and controls (`web/src/game/perspective.ts:1–17`). Sliders only appear in first person; third person keeps orientation-based defaults (`web/src/App.tsx:318–335`, `web/src/game/Game.ts:5528–5546`). |
| Camera collision and aiming | Exists in code | FP stays on the resolved player centre and clamps eye height to floor and ceiling. TP samples colliders and mine walls (`web/src/game/Game.ts:5542–5547,5622–5646`). Aim rejects occluded targets (`Game.ts:3341–3352`). This audit does not establish parity for all interactions, tight spaces or mounts. |
| Animated first-person hands, equipment and preserved third-person avatars | Exists in code | Hands use worn armour, equipped main/off-hand models and family-aware poses (`web/src/game/Game.ts:5551–5558`, `web/src/game/engine/firstPerson.ts:191–219,251–288`). Other players still see the third-person rig (`Game.ts:7783`). Full family coverage is unverified. |
| Human creator, appearance and preview | Partial | Name, 3 builds, 5 skin tones, 4 hairstyles, 6 hair colours, 2 beard options and 6 coats; no independent face control (`web/src/App.tsx:401–470`, `web/src/game/look.ts:10–16`). Selector shows actual gear (`web/src/ui/Online.tsx:208–228`), but New Character rebuilt using whichever hero's equipment was in memory (`web/src/game/Game.ts:1458–1462,1622–1630,8572–8604`). |
| Appearance persistence | Exists for current options | `vm_characters.look` stores JSONB containing `body`, `skin`, `hair`, `hairColor`, `coat`, and `beard`; the cleaner defaults older looks to clean-shaven (`web/server/schema.sql:42–46,669–679`). Client sends the look through `vm_create_character` for both backends, with solo running the same schema in PGlite (`web/src/net/realm.ts:184–185`, `web/src/net/solo.ts:286–292`). |
| Ten character save slots and selector | Partial | Existing character cards have Play and a delete confirmation, but no numbered ten-slot picker and creation is capped at six in the UI and in the create and online import RPCs. Worlds have their own independent six-world cap (`web/src/ui/Online.tsx:520–586`, `web/server/schema.sql:949–956,985–992,1040–1045`). |
| Solo save and reload | Exists; no title Continue | Single Player → character Play → world Play calls `vm_enter` and restores saved state (`web/src/App.tsx:259–270`, `web/src/ui/Online.tsx:259–279,388–392`, `web/src/game/Game.ts:8797–8811`). The entire local PGlite DB is one gzip snapshot in IndexedDB (`veyrmarch-solo-snapshot`, store `s`, key `db`). Backups use `VEYRSAVE` + v1 JSON header + dump. LocalStorage holds the device identity and selected character ID; old `veyrmarch.v2.slot0..2` keys are import-only (`web/src/net/solo.ts:59–77,109–126`, `web/src/ui/Online.tsx:15,224–226`, `web/src/net/migrate.ts:50–63`). |

## Playable slice

Show the real starter outfit in New Character, regardless of the previously selected hero. Returning to a saved character still restores their own preview gear. The preview is client-only; a test compares its starter items with the actual `vm_create_character` result. This does not change rewards, the save format, existing saves, or V02a's solo write, snapshot and reload code.

## Assets

No new assets were needed. The preview uses the existing in-repo starter outfit; no Drive assets were used. The direct vault link required sign-in, but authenticated Drive access located the [Master Asset Library vault](https://drive.google.com/drive/folders/1qHk95WAQQpxIRU10U34tHECygbMZhzpe), [START_HERE_FOR_CLAUDE.md](https://docs.google.com/document/d/1gqlnW42K8MGfqUFRbck2IyVUQ1Px2j11/edit), the [master asset catalogue](https://drive.google.com/file/d/1Cvgry6wcC7ROW-NGa-PTvqMcepx46cVj/view), and [Meshy stuff](https://drive.google.com/drive/folders/1urlWF-UcIq6prLWEuNBs_ObmN4eL73vB). Before creating face customization assets, search these sources for suitable face or head assets and verify each file's licence.

## Decisions and remaining work

- **Ten character slots:** Charlie must approve changing the shared `vm_create_character` and `vm_import_character` RPC caps from six to ten before a corresponding live function update. Keep the separate world cap and existing character IDs/saves; no new save format is needed.
- **Face customization:** Agree the player-facing face options and approve the shared `vm_clean_look` change so the new field survives create and reload. Existing looks must default to the current face. A client-only control would silently lose the choice on save.
- **Title Continue:** There is no title shortcut; selecting the character and world is how players reload. This is an observation, not additional V03 scope.
