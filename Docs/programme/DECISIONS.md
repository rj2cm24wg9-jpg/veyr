# Owner decisions (D1–D28)

Every decision is **open** until the owner records a choice here. Only the owner changes a status: a commit by the owner, or a pull request the owner approves with the text "approved D<n>". Silence is not approval. The questions, advantages and what each blocks are in `AAA_QUALITY_UPGRADE_PLAN.md` §6.

| ID | Question | Options | Recommendation (not approval) | Status | Owner's choice | Date | Reason |
| --- | --- | --- | --- | --- | --- | --- | --- |
| D1 | How do Marks and Talents fit together? | (a) keep both; (b) remove Talents; (c) evidence-gated Disciplines | (c) | open | — | — | — |
| D2 | Which platform is production? | Web / Unity / hybrid | Web; freeze Unity; re-evaluate after the gate (Q-07 deferred) | open | — | — | — |
| D3 | Should `main` become the production branch? | (a) merge PR #1 (fast-forward), switch Vercel to `main`; (b) keep deploying from the Devin branch | (a) after P0-03a evidence | open | — | — | — |
| D4 | What art direction for characters? | (a) KayKit proportions; (b) custom stylised-real base | (b) for the player and named NPCs; KayKit for crowds | open | — | — | — |
| D5 | What art budget? | £0 / modest commissions / an outsourced team | Modest: the player base and rig first; boss models only after their mechanics are playable | open | — | — | — |
| D6 | Reference devices? | Buy / borrow / none | Borrow or buy the five in §4 | open | — | — | — |
| D7 | Error reporting? | A hosted free tier / self-hosted / none | A hosted free tier, no personal data, opt-out | open | — | — | — |
| D8 | Realtime identity? | Anonymous sign-in / minted JWT / stay public | Spike, then one of the first two; never stay public | open | — | — | — |
| D9 | Supabase plan and a test project? | Free / Pro; a separate test project | A free test project now; Pro before more than one simultaneous four-player world | open | — | — | — |
| D10 | An authoritative host (Stage C)? | Durable Objects / a Node service / none yet | None yet; decide after MP-30S | open | — | — | — |
| D11 | Which co-op numbers? | Config A (hp 1.0/2.0/3.1/4.3, dmg 1.0/1.10/1.20/1.30) / Config B (hp 1.0/1.8/2.6/3.4) | Config A as default data; test both in MP-51 | open | — | — | — |
| D12 | Revive rules? | MP design §6.1 table / variations | Approve as starting data | open | — | — | — |
| D13 | How is health persisted? | Full reset / bounded persistence | Bounded persistence | open | — | — | — |
| D14 | Chapter II online scope? | Ship without naming / wait for naming online | Ship Chapter II behind the flag; naming online before Act IV online | open | — | — | — |
| D15 | Finlay vs Finster (canon)? | P1 Finlay *is* Finster / rename / keep both | P1 | open | — | — | — |
| D16 | Campaign order? | Accept the shipped order / restore the bible's | Accept the shipped order | open | — | — | — |
| D17 | Epilogue and telemetry? | Approve the campaign §8 ending; approve opt-in telemetry | Approve the epilogue's approved elements now; proposals case by case; telemetry opt-in | open | — | — | — |
| D18 | Canon proposals P2–P5? | Approve or reject each | Owner's call; none is needed for mechanics | open | — | — | — |
| D19 | Cuts and simplifications? | Bounties → Hunts, errands cut, the Iron Pick off sale, no free jump, three status effects | Approve | open | — | — | — |
| D20 | the default gamepad layout? | (a) the V5 layout: A interact, B roll, RT heavy, X swap, with "Classic" as an option; (b) keep today's layout as the default with V5 as an option | (a), with a one-time change card | open | — | — | — |
| D21 | if the Medium shadow pass cannot fit 55 calls after the budget recovery, what then? | (a) a 25 m shadow distance; (b) one cascade; (c) blob shadows + actor-only shadows; (d) raise the Medium budget | Choose among (a)–(c) on the BENCH-02 evidence; never (d) without a real-device measurement | open | — | — | — |
| D22 | Graphics art target (V6)? | (a) grounded-realistic; (b) stylised-real/painterly (bible + V5); (c) photoreal | (a) — `Docs/graphics/GRAPHICS_ART_DIRECTION_V6.md` §9 | open | — | — | — |
| D23 | Renderer path (V6)? | (a) stay on WebGLRenderer, port-ready chunks, WebGPU spike GX-B07; (b) migrate to WebGPURenderer now; (c) change engine (Unity/Unreal) | (a); decide (b) only on GX-B07 evidence; (c) only if the product leaves the browser | open | — | — | — |
| D24 | Graphics art budget tier (V6; refines D5)? | T0 £0 / T1 ≈ £6–15k / T2 ≈ £25–45k / T3 £80k+ (estimates) | T0 now; T1 after VQ #1 passes | open | — | — | — |
| D25 | Character and animation sources (V6; refines D4)? | Characters C1 commission / C2 MetaHuman-derived / C3 pack / C4 in-house; animation A1 library / A2 Mixamo / A3 own capture / A4 animator | C1 + A1 (after written web-delivery licence checks); A2 for greybox only | open | — | — | — |
| D26 | Provenance of key art and zone art? | Confirm source and rights / replace | Owner states the source of `keyart*.webp` and `zone-*.webp`; replace if rights are unclear | open | — | — | — |
| D27 | Boss concept approvals (Grave King first)? | Approve each concept before modelling / delegate | Approve each concept; Grave King before any boss spend | open | — | — | — |
| D28 | Do the Quaternius Asset Licence v1.0 terms allow the five `animal_*.glb` models to ship in a browser game? | Read the licence text and record the clause, then `confirmed` with `rights_evidence` / replace the animals (GX-D01–D06 already retire them) | Read the licence and record the clause; they were listed as CC0 in error (13 Dec 2026) | open | — | — | — |
