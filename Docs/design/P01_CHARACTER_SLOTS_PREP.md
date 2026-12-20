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

The menu and realm/save owners need to agree the local and hosted limits and land a coordinated capacity contract before P01 can become playable. Keep character UUIDs and existing saves, do not repurpose import source slots as character slots, and keep delete targeted by UUID with an explicit cancel path. Then exercise an old save through the creator, fill slot ten, verify the eleventh refusal, cancel deletion, and verify that other character IDs, gear and world associations survive reload. Run the desktop and mobile flow with no new console errors; no gameplay evidence exists for this note-only checkpoint.
