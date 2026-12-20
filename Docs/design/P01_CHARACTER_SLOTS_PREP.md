# WIP — P01 human creator and ten character slots

[P01](https://app.notion.com/p/43c9e6f3587b81478e6ad80b3788376d) is unassigned, Queued, #27, with V01–02 as its prerequisite. This branch starts at `0dc5edd55ba663520d0974d11dbf07e976c2bb55` (fresh `origin/main`). The saved tracker view shows no branch on the row; the remote branch audit found no P01 branch.

## Dependency-order check after W10

| Order | Skipped | Evidence |
| --- | --- | --- |
| 16 | W03 | Astra, Review, `codex/w03-authority-prep`; needs W02/W10/Q02/Q06. |
| 17 | W04 | Tracker blank, but B2 already has `devin-b2-w04-starter-region` at `4c149df`; needs W01/W02. |
| 18 | W05 | Tracker blank, but B1 owns the tunnel pilot at `devin-b1-w05-underground-prep` (`9283e18`); needs W03/W04/E02. |
| 19–20 | E03/E04 | Astra prep branches in Review. B1 also owns the E04 follow-on. |
| 21 | B01 | Existing B3 prep at `62895c1`; full integration still needs W10/W03/E04. |
| 22–23 | B02/B03 | Astra's prep branches are in Review; B03 depends on B02/W03. |
| 24 | W11 | Reserved for B2 in lane instructions even though the tracker is blank; needs E03/E04. |
| 25 | W12 | Existing B3 pilot at `4a05398`; full transport needs W05/B03. |
| 26 | P03 | Astra, Review, `codex/p03-hands-equipment-prep`; needs P02/W02. |

## Integration boundary

The existing creator uses `App.tsx` and `ui/Online.tsx` for solo and hosted profiles, with `net/realm.ts` dispatching create, import and delete. The UI disables New Character at six; both `vm_create_character` and `vm_import_character` in `web/server/schema.sql` independently reject the seventh active character. Raising only the UI cap would show an unusable slot; spoofing characters or adding a second store would bypass the shared save/authority path. The deletion prompt also lives in the shared character menu. There is no WIP gameplay flag, new asset, schema edit or migration.

## Charlie decision pending — 10, 12, or “20 backpack”

The tracker still says ten characters, but that does not resolve the current decision. No option is selected. The implemented character limit remains six. Character profiles and the backpack are separate systems; “20 backpack” is not approval for 20 characters or a definition of what a backpack slot counts.

| Option | Menu | Backend / realm | Saves and import | Migration impact |
| --- | --- | --- | --- | --- |
| 10 character slots | Show capacity for ten and stop New Character at ten once the authoritative cap is available. | Coordinated create/import cap of ten for each approved realm; no client-only override. | Preserve UUIDs, gear and world associations; existing profiles need no rewrite. Eligible imports count toward the same cap; keep legacy import-source IDs and import allowance unchanged. | No table change or save rewrite required for a count-limit change. Hosted rollout would still require an approved DB function update; no rollout here. |
| 12 character slots | Same rules with twelve; verify browsing and deletion confirmation on narrow screens. | Coordinated create/import cap of twelve for each approved realm. | Same existing saves and eligible import rules; test the twelfth and thirteenth rather than assuming ten. | Same as ten: no table change or save rewrite expected, but separately approved hosted DB function update required. |
| “20 backpack” | If this means 20 backpack slots, leave the character menu unchanged by this option; propose capacity feedback in the backpack, not the creator. If Charlie means 20 characters instead, show a character cap of twenty only after matching backend support. | Backpack interpretation needs a definition of what counts (e.g. stacks vs. item units) and owner-approved rules across inventory grants and transfers; do not change character create/import. Character interpretation needs a coordinated create/import cap of twenty. | Backpack interpretation must preserve existing items and define how over-cap saved/imported inventories are handled, with no silent loss; import-source limits stay separate. Character interpretation preserves UUIDs and uses the same import rules as ten/twelve. | Backpack migration need is undetermined until storage/overflow semantics are approved. Character interpretation has the same DB-function rollout requirement as ten/twelve. |

The menu and realm/save owners need Charlie's selection and approval for any local versus hosted differences. After approval, exercise a legacy save through the creator, fill the selected final character slot, verify refusal at the next slot, cancel deletion, and verify that other character IDs, gear and world associations survive reload on desktop and mobile. No production change or migration is proposed for this checkpoint.
