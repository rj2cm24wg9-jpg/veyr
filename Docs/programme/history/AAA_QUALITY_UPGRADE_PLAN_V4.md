> **HISTORY — NOT ACTIVE.** The V4 master plan, kept for reference. The active plan is `Docs/programme/AAA_QUALITY_UPGRADE_PLAN.md` (V5).

# Veyrmarch: AAA-ambition quality upgrade plan

Written 29 November 2026; **V4 the same day** (stage order, single decision register, benchmark baseline, corrections in §13, change log §14); earlier revised after the owner's review (multiplayer audit, co-op difficulty, roadmap order, technical corrections; corrections in §13, change log in §14). Audited build: branch `devin/veyrmarch-overhaul`, commit `eb6ca56`, the build serving https://veyrmarch.vercel.app.

Companion documents:

| Document | What it holds |
| --- | --- |
| `Docs/programme/DEVIN_TRANSFORMATION_MANDATE.md` | The instructions to hand to Devin |
| `Docs/programme/TRANSFORMATION_BACKLOG.md` | Every task with an ID, priority, dependencies, effort, acceptance and tests (deliverable 5) |
| `Docs/art/ASSET_AND_GRAPHICS_PIPELINE.md` | Rendering, 3D assets, animation, textures, audio |
| `Docs/programme/REUSABLE_CODE_RESEARCH.md` | OpenWiki status, open-source code, asset sources, licences |
| `Docs/design/MULTIPLAYER_AND_COOP_DIFFICULTY_DESIGN.md` | Multiplayer audit, authority and security design, Chapter II online, co-op challenge, rewards, revive, sync, progression |
| `Docs/programme/MULTIPLAYER_TEST_SPECIFICATION.md` | Multiplayer test layers, 26 scenarios, security assertions, soak test |
| `Docs/programme/GAMEPLAY_QUALITY_AUDIT.md` | Third audit: every system classified, pacing and economy from data, what to keep, cut, build |
| `Docs/design/GAMEPLAY_EXPERIENCE_AND_CAMPAIGN_DESIGN.md` | The player journey from first launch to endgame; combat, enemies, bosses, regions, ending |
| `Docs/design/QUEST_NARRATIVE_AND_PROGRESSION_MAP.md` | Quests, flags, NPC arcs, progression, equipment, economy, resources, save migration |
| `Docs/programme/END_TO_END_PLAYTHROUGH_TEST_SPECIFICATION.md` | Solo, two- and four-player campaign tests, mixed progression, failure recovery, human playtests; V4 combat, boss, regression, controls, visual, performance and accessibility tests |
| `Docs/programme/DEVIN_V4_HANDOVER.md` | **Start here.** What changed in V4, exact order, first tasks, blocked tasks, costs, gate |
| `Docs/perf/BENCH_BASELINE_2026-11-29.md` | Measured renderer counts for six named views |

## 0. Read this first

**What Veyrmarch can become.** A stylised-real, atmospheric, phone-first browser action RPG with weighty combat, memorable absurd bosses and a world that marks you for what you do. That is a credible, distinctive target.

**What it cannot become on this stack and budget.** Red Dead Redemption 2, GTA VI or Kingdom Come II fidelity. Those games rest on thousands of artist-years, motion capture, and console or PC rendering features (path-traced or baked global illumination, virtualised geometry, streaming of tens of gigabytes) that a browser on a phone cannot run. This plan uses those games as **standards for craft**: composition, lighting intent, animation weight, density of meaning in a scene, and the care in each interaction. It does not promise their pixels.

**The realistic visual ceiling** is the level of well-made stylised games: Valheim's atmosphere, Tunic's readability, Sea of Thieves' water and light. The existing `Docs/VISUAL_AUDIT.md` reached the same conclusion; this plan agrees and makes it measurable.

**The biggest single finding** is not graphical. The live game is the web build, but the repository's governing documents still describe the web build as a frozen reference for a Unity game. Every agent so far has had to work around that contradiction. Fixing the project's authority (Phase 0) is the cheapest, highest-value change available.

**V4.** The order of work is now Stages 0–6 (§10.0). Decisions are in one register (§11), all unapproved. The measured renderer baseline is in `Docs/perf/BENCH_BASELINE_2026-11-29.md`. Devin starts from `DEVIN_V4_HANDOVER.md`.

## 1. How this audit was done, and its limits

| Step | Done | Evidence or limit |
| --- | --- | --- |
| Production deployment identified | Yes | Vercel project `veyrmarch` (`prj_oeaYJF…`), latest production deployment `dpl_3ByAL6yFN85Dz34oVKUksU7Qd4pN`, READY, created 23 Nov 2026 15:34 UTC from `devin/veyrmarch-overhaul` @ `eb6ca56dcb0d…`. The four previous production deployments are all from the same branch. |
| Live page fetched | Yes, HTML only | Fetched through the Vercel connector: served `index.html` references the same stylesheet hash (`index-D4O___Am.css`) as a local build of `eb6ca56`. The JS entry hash differs (`Cfzyp6nz` live vs `5pWR2Yae` local), which is expected because the Supabase variables are baked in at build time on Vercel. The shell in this environment cannot reach `*.vercel.app` directly. |
| Branches and history compared | Yes | `main` is `fac5197` (6 Oct 2026). `devin/veyrmarch-overhaul` is 98 commits ahead and `main` is a strict ancestor, so PR #1 fast-forwards. `claude/lucid-rubin-95ao1j` (9 Oct) is also an ancestor of the overhaul branch. The overhaul branch is a superset of every branch. |
| PR #1 | Read (web page) | Open, unmerged, 98 commits, no reviews. Its description already flags the Marks/Talents conflict. Check status was not visible to this session. |
| Tests | Yes | `npm test` in `web/`: **80 pass, 0 fail**, 19.3 s (OVERHAUL_NOTES still says 67). |
| Production build | Yes | `npm run build` passes (tsc + Vite, ~15 s). See §8 for sizes. |
| .NET simulation tests | **No** | No .NET SDK in this environment. Not claimed. |
| Unity project | Read only | 66 C# files, ~12,400 lines. Never opened in Unity by anyone (KNOWN_ISSUES ENV-1 still true). |
| Played the game | Partly | Local `vite preview` of `eb6ca56` in headless Chrome with software WebGL (SwiftShader), title screen to the world on a landscape phone viewport (844x390, Low), title and menus on portrait phone (390x844) and desktop (1280x720, High). See §2.5. Software rendering runs at a few frames per second, so this proves flow and layout, **not** feel or frame rate. No real phone, GPU, gamepad or audio check was possible. |
| OpenWiki | **Not available** | No OpenWiki or wiki MCP connector is configured in this session (tool search found none). Nothing in this plan claims an OpenWiki query. |
| Web research | Yes | Licences and repositories in `REUSABLE_CODE_RESEARCH.md`; each row says whether the licence was confirmed this session. |

Nothing in this plan is a real-device performance number. Where a number is a target, it says so.

## 2. What exists today (verified, not from the docs)

### 2.1 Stack and size

| Item | Verified state |
| --- | --- |
| Client | React 19, TypeScript 5.7, Vite 6, three.js 0.186, Tailwind 4 |
| Backend | Supabase (Postgres + Realtime) for online realms; the same SQL runs in the browser through PGlite for single player |
| Code | `web/src` + `web/server`: ~40,600 lines. `Game.ts` alone is **5,377 lines** (docs say 4,450 and 4,900: it keeps growing) |
| Content | 9 zones (Hearthfen/forest, castle, Kingdom, Hunting Grounds, Kennels, Mire, Black Keep, Wasteland, Citadel), bosses Cookie, Boe, Finlay, Grave King, 30+ creature kinds, quest chain, shops, shrines, fast travel |
| Systems built | Light/heavy/3-hit combo, charge, roll with i-frames, block, timed parry, riposte, target lock, critical blows, backstab and reeling openings, one spell (Ember), stamina, XP and levels to 25, armour sets and item modifiers, crafting, gathering, mining gates, Marks (10, three ranks), Talents (4 trees), bestiary ranks, deeds, rumours, Places, 22 hidden finds, bounties, boss rematches, naming the dead, cold open, trophy rack, character card, minimap, offline service worker, save to file |
| Multiplayer | Realms up to 4 players; server owns items, loot, progress and boss health; one client ("runner") simulates enemies |
| Tests | 80 Node tests (rules, quests, talents, marks, renown, naming, mining, codex, identity, server RPC on PGlite); seven Playwright harness scripts in `web/scripts` that are **not** in CI |
| CI | `.github/workflows/ci.yml` runs .NET and web build/tests on push to `main`, `claude/**`, `slice/**` and on pull requests. Pushes to `devin/**` are only checked through PR #1 |

### 2.2 Rendering, measured from the code

| Area | State at `eb6ca56` |
| --- | --- |
| Materials | Constructions in `web/src` (V4 recount of `new Mesh…Material`): 56 Lambert, 15 Phong, 13 Standard (mostly glTF models), 24 Basic. V3's 71/16/21/30 counted every mention, not constructions. The world is still almost entirely non-PBR |
| Textures | Generated on a canvas at runtime (`engine/textures.ts`). No image textures on the world, no KTX2, no texture compression |
| Models | 14 glTF/GLB files in `public/models` (4.5 MB): KayKit adventurers and skeletons, Quaternius animals, loaded with Meshopt. Everything else is procedural primitives |
| Animation | glTF clips scrubbed by game state (`ModelActor.pose`) for modelled actors; hand-written procedural poses (`engine/rig.ts`) for the rest and as fallback. No blend trees, no root motion, no IK, no additive layers |
| Lighting | Hemisphere + one directional sun + point lights. **No image-based lighting**: no `PMREMGenerator`, no `scene.environment`. ACES filmic tone mapping |
| Shadows | One directional shadow map, PCF, 4096 px over ~110 m on High, 1024 on Medium, off on Low. No cascades |
| Post | High only: GTAO ambient occlusion, Unreal bloom, colour grade, vignette, damage flash. Medium and Low get no post. MSAA from the renderer on Medium and High |
| Culling and LOD | **No `THREE.LOD` anywhere.** 8 `InstancedMesh` uses. Every glTF mesh is set to `frustumCulled = false` in `engine/models.ts`, so off-screen characters are always drawn |
| Water | One shared animated shader (ripples, Fresnel sky, glitter, bank foam) |
| Weather | Per-zone particles (smoke, ash, mist). No rain, snow or wind system that affects the world |
| Measured cost (headless counts, V4 benchmark) | Hearthfen square at Low, 1280×720: 254 calls / 779,425 triangles / 36 programs; at Medium the same geometry with 108 programs. Six named views in `Docs/perf/BENCH_BASELINE_2026-11-29.md`. Counts only, not times |

### 2.3 Combat, measured from the code

`resolveSwing()` in `Game.ts` tests every foe once, at one instant, against a radius and an arc in front of the player. Weapon families change the arc and reach only; every weapon uses the same three light swings and one heavy. Feedback already present: hit-stop (55 ms light, 90 ms heavy), camera shake, sparks, damage numbers, crits, a blade trail. Foes run a clear state machine (`idle → chase → tell → active → recover`, `stagger`, `dead`) mapped onto clips. Combat is, as GAME_DIRECTION says, the best thing in the game. Its ceiling is set by the single-instant hit test and the shared moveset.

### 2.4 Interface

React overlay with a leather-and-brass CSS theme, painted key art (strong), SVG item icons drawn in code, safe-area insets handled, gamepad polling in `Game.ts`, touch controls in `ui/Controls.tsx`. Fonts load from Google Fonts at runtime, which fails offline (the service worker does not cache them) and sends player IP addresses to Google. The title screen is the most finished screen in the game.

### 2.5 Observed in play (headless, 29 Nov)

Local `vite preview` of `eb6ca56`, headless Chrome, SwiftShader, landscape phone viewport 844x390 with touch, **Low** quality. Screenshots were reviewed, not archived in the repo.

| Observation | Note |
| --- | --- |
| Title to controllable character: **46 s** in this environment, of which most is the single-player database opening ("Opening your worlds on this device…") | Software rendering inflates this; measure on a phone (P0-09). The single-player flow for a new player needs six taps (Single Player → New Character → Create → Continue → New World → Create) |
| Counts at spawn (Kingsroad cold open), Low: **119 draw calls, 303 k triangles, 36 shader programs, 282 textures, 248 geometries** | Valid as counts. 36 programs reflects the mixed material types (C6). Triangles already above the Low phone budget at the very first view |
| The player, seen from behind for the whole game, reads as a brown hooded sack at phone size: no readable shoulders, arms or weapon silhouette | Strongest single argument for A-02 and A-03 |
| HUD on a landscape phone: the vitals panel takes about a quarter of the width; the hint banner overlaps the objective and centre of view; the interaction prompt ("Rest (your bedroll)") sits over the action cluster | U-06, U-07 |
| Bag on a landscape phone: equipment slots, a large empty grid and an empty detail column ("Tap an item.") | U-08 |
| Desktop 1280x720 High: the title screen renders well; High quality in software rendering is too slow for this harness to reach the world in 20 minutes, which is a harness limit, not a game finding | — |
| Fonts: Google Fonts blocked in the harness; the game fell back to system serif without breaking layout | P0-05 |

## 3. Reconciling the old documents

| Document (date, commit) | Claim | True now? | Resolution |
| --- | --- | --- | --- |
| README (7 Oct) | "A third-person RPG for iOS and Android, built in Unity 6" | **No.** The shipped game is the web build | Rewrite the top of README (P0-01) |
| PROJECT_AUDIT (6 Oct, `claude/lucid-rubin`) | Web build "kept as a behavioural reference, not extended" | **No.** 98 commits of features since | Supersede with this plan; keep the file as history |
| TECHNICAL_DEBT TD-010 | "Keep `web/` frozen; do not add systems there" | **Contradicts reality** | Close TD-010 by owner decision D2 |
| KNOWN_ISSUES P2-2 | Production serves the pre-Phase-2 build `6120c5b` | **No.** Production is `eb6ca56` | Close |
| KNOWN_ISSUES WEB-3 | 74–195 draw calls, ≤0.8 M triangles | Partly. Hearthfen now ~250 draw calls at Low | Replace with the budget table (§8) |
| VISUAL_AUDIT (22 Nov, `707cc91`) | No glTF loader, no AO, no AA after post, flat water | **No.** Commits `a9aaca7`, `8a17237`, `00f1745`, `dcd966d` added GTAO, MSAA, height fog, glTF + Meshopt, water shader | Its roadmap items Q1, Q3, Q5, Q6 and part of M1 are done. Q2 (IBL), Q4 (cascades), Q7 (dense ground cover outside two zones), Q9, Q10 and most M-items remain |
| VISUAL_AUDIT scores | Characters 2/10, animation 2/10 | Improved by modelled KayKit/Quaternius actors; still low because clips are scrubbed, not blended | Re-score after Phase 1 |
| GAME_DIRECTION (22 Nov) | "No classes and no skill points" | Conflicts with the **design bible §10**, which says ranks rise "by use and by spending skill points from levels and books" | See decision D1 |
| OVERHAUL_NOTES (23 Nov) | 67 tests; `Game.ts` ~4,900 lines | 80 tests; 5,377 lines | Update numbers when next edited |
| Art bible §3 | **DECIDED: stylised-real**, humans 7–7.5 heads, "not chibi, not Fortnite" | The KayKit adventurer models are chunky and big-headed; `ModelActor` shrinks heads with `headScale` as a patch | See decision D4 |
| Art bible §27 | Player 12–18k tris, NPC 6–8k, LOD1 for all | No LODs exist | P1 work in the pipeline doc |
| PR #1 description | Mergeable | `main` is an ancestor; it fast-forwards | Decision D3 |

## 4. Design conflicts and recommended resolutions

| ID | Conflict | Recommendation | Why |
| --- | --- | --- | --- |
| C1 | **Marks vs Talents.** Marks are evidence-earned passives. Talents spend one point per level in four trees (Might, Guard, Ember, Way). GAME_DIRECTION says no skill points. | **Keep both, reconcile them with the bible.** Bible §10 already allows points from levels. Make Talents *evidence-gated*: a talent node opens only when the related Mark (or use counter) has reached a threshold, and points come from levels. Marks stay automatic. Rename the Journal tab to "Disciplines" to match the bible. | Preserves "you become what you do" (you can only invest where you have practised) and keeps the player agency of spending points. No existing save loses anything: spent points stay spent; locked nodes that a save already owns stay owned. |
| C2 | **Web vs Unity as the production game.** | Make the web build the production game in the governing docs. Freeze the Unity track (do not delete). See §9. | All content, players and saves are in the web build. Unity has never compiled in Unity. |
| C3 | **Duplicated rules** (`web/src/game/rules.ts` vs `Veyr.Sim`) | Stop treating `Veyr.Sim` as authority for the web game. The web game's authority is its own TypeScript rules plus the SQL functions in `web/server/schema.sql`. | Two authorities that disagree is worse than one. |
| C4 | **Stylised-real vs KayKit chunk** | Short term, keep KayKit (it is a large improvement and CC0). Long term, commission or build one custom player base mesh and a shared humanoid rig at 7–7.5 heads, and retarget the existing clip names onto it. | The player is on screen 100% of the time; it is the asset with the highest return. |
| C5 | **"No daily reset" vs bounties** | Already resolved in code (standing board). Keep. | — |
| C6 | **Art bible "one lit shader" vs 4 material types** | Converge on `MeshStandardMaterial` (with the existing painted noise chunk injected) plus one foliage, one water, one VFX shader, as the bible says. | Fewer shader programs, consistent light response, IBL works. |

## 5. Graphics and visual quality: findings and direction

The direction stays the art bible's **stylised-real** with VISUAL_AUDIT's "Painted Dusk" lighting language. The order below is by visual gain per unit of risk. Task IDs refer to the backlog.

### A. World and environments

| Finding | Direction | Backlog |
| --- | --- | --- |
| Terrain is one vertex-coloured sheet with a single detail texture | Splat-mapped terrain: 4 layers (grass, dirt, rock, path) per zone from a weight texture, triplanar on slopes, macro variation noise to break tiling | G-10 |
| Ground cover dense in Hearthfen and Kingdom only | Shared GPU grass ring for every outdoor zone, density by tier, wind-animated, coloured from the splat | G-11 |
| Buildings are bevel-less boxes | A modular medieval kit (timber frame, pale stone, roof, trim sheet) built once, used everywhere. Keep procedural *placement*, replace procedural *geometry* | A-20 |
| Rocks and cliffs are primitives | A sculpted rock and cliff set (6 rocks, 4 cliff pieces), reused with tint | A-21 |
| Trees read at distance, poor close up | Three hero tree species with cards and impostor LODs | A-22 |
| Horizon is fog | Impostor landmarks ("horizon hunger" pillar): next region's castle or tower always visible from the current one | G-14 |
| No weather beyond particles | Rain, wind and fog fronts per zone, driven by one weather state that affects wetness on materials, particle density, audio and NPC behaviour | G-15 |
| Interiors are dark corridors | Each interior gets a light plan: visible fires and windows, baked AO on the kit, warm key + cool fill rule from the art bible | G-16 |

### B. Lighting and rendering

| Finding | Direction | Backlog |
| --- | --- | --- |
| No IBL | Render the sky dome to a small cube map with PMREM on zone or hour change; set `scene.environment`. Required for PBR to look right | G-01 |
| World on Lambert/Phong | Migrate world materials to `MeshStandardMaterial` with the painted chunk preserved, roughness/metal maps from the trim sheets | G-02 |
| One shadow map | Cascaded shadows (three.js `CSM` addon): 3 on High, 2 on Medium, blob shadows on Low | G-03 |
| Post only on High | Medium gets grade + cheap bloom; Low gets grade only (bible §26 says Low must keep the grade) | G-04 |
| Atmosphere | Height fog exists. Add sun-direction in-scatter colour and light shafts tied to fog density for "honey shaft" moments | G-05 |
| Global illumination | Not feasible at runtime on phones. Use baked vertex AO on the kit, light probes (`LightProbe` from the cube map) for characters, and hand-placed fill lights in interiors | G-06 |
| Post stack | Evaluate moving to `pmndrs/postprocessing` (single merged effect pass) with N8AO instead of GTAO. Only adopt if it measures faster on the reference devices | G-07 |

### C. Characters and creatures

| Finding | Direction | Backlog |
| --- | --- | --- |
| Player, villagers: KayKit adventurers with head shrink | Custom player base mesh (male/female body variants, 7–7.5 heads), 12–18k tris, one shared humanoid skeleton, modular armour slots that skin to it | A-01, A-02 |
| Armour is grafted geometry | Modular equipment: head, chest, hands, legs, feet, cloak, back weapon, each a skinned mesh on the shared skeleton, swapped at runtime (the current `syncGear` interface stays) | A-03 |
| Goblins, undead, beasts share kits | One hero mesh per foe family (goblin, wolf, undead soldier, drowned, toy) with 2–3 variants by material and attachment | A-04 |
| Bosses are procedural or reused models | Each boss gets a bespoke model and move set: Cookie, Boe, Finlay, Grave King, in that order of player reach | A-05..A-08 |

### D. Animation

Target: weight, anticipation and follow-through in every attack, and no visible popping.

| Need | Direction | Backlog |
| --- | --- | --- |
| Locomotion | 1D blend (idle–walk–run–sprint) by speed, with start, stop and 180° turn clips; strafe blend for target lock | N-01 |
| Attacks | Per weapon family: 3 light, 1 heavy, 1 charged, 1 running attack, each with authored anticipation, active window and recovery, driving gameplay timing from clip events | N-02 |
| Reactions | Directional hit reactions (front, back, left, right), stagger, knockdown and get-up, deaths by direction | N-03 |
| Layers | Upper-body layer for drinking, casting and blocking while moving | N-04 |
| Feet | Two-bone foot IK on slopes for player and bosses (the procedural rig already knows ground height) | N-05 |
| Creatures | Quadruped locomotion blend and pounce/bite/howl sets for wolves and hounds | N-06 |
| Faces | Blink, look-at and jaw-flap on dialogue for the player and named NPCs; no full facial capture | N-07 |

### E. Cinematics and presentation

Boss reveals already exist (camera sweep, name card, line). Extend them into a small, data-driven **shot system**: a list of camera keys, a letterbox, a hold, a skip. Use it for boss intros and phase changes, region reveals on first entry, Mark rank-ups (a short close-up of the new charm), and the first sight of each landmark. Dialogue gets an over-the-shoulder framing with depth of field on High. Backlog C-01..C-05.

### F. Effects and atmosphere

Present: sparks, blade trail, hit-stop, shake, smoke, ash, mist. Missing: impact decals and surface-specific hits (wood, stone, flesh, bone, metal), dust on roll and landing, footstep puffs and prints in snow and mud, fire with light flicker on all torches, ember spell trail and impact light, boss-signature effects (Cookie's thread, Boe's bell, Finlay's blade oath, the Grave King's ash), rain splashes and wet sheen. Blood stays restrained (bible: "grief, not gore-poster"). Backlog F-01..F-08.

## 6. Gameplay transformation

### Combat (backlog K-01..K-12; V4 IDs CB-01..CB-16, mapping in backlog Part E)

1. **Swept hit detection.** Replace the single-instant arc test with a swept capsule along the weapon's path during the clip's active frames, using per-foe hurt capsules. This is the change that makes everything else feel right: hits land where the blade is.
2. **Weapon movesets** per family (sword, axe, mace, spear, greatsword, dagger), data-driven: timings, stamina, poise damage, reach, from `items.ts`.
3. **Poise and stagger**: every foe has poise that heavy blows break; staggered foes take openings (the "Reeling" bonus already exists).
4. **Telegraphs**: every foe attack gets a body wind-up of at least 300 ms and one readable audio cue; colour is never the only tell (art bible "readable combat").
5. **Parry and guard**: guard meter on block; perfect parry staggers light foes; Still Hand Mark widens the window (already exists).
6. **Lock-on**: lock exists; add switch-target with the right stick or swipe, and auto-release rules on camera obstruction.
7. **Finishers** on staggered or downed foes (GAME_DIRECTION idea 13).
8. **Enemy combos and mix-ups** so the tenth wolf fight differs from the first.

### Enemies and AI (backlog I-01..I-06; V4: EN-01..03)

- Replace straight-line chase with navmesh paths (recast-navigation-js) in interiors and towns.
- Attack tokens: at most two attackers commit at once; the others circle and feint. (Pack turn-taking exists; formalise it.)
- Roles per family: goblin skirmisher, shield, thrower, shaman who heals; wolves flank; undead advance in lines.
- Perception: sight cone, hearing (sprint and combat noise), lose-and-search state, return home.
- Night variants: some foes only at night, stronger packs, quieter stealth for the player.
- Named roaming elites that remember killing you (GAME_DIRECTION idea 33).

### Exploration (backlog E-01..E-08)

Each zone gets, at minimum: one hidden place with a named reward (finds exist; add authored spaces, not just caches), one optional mini-boss, one environmental puzzle, one landmark with a view, and one rumour that points at it. Add a roaming merchant, NPC day schedules in Hearthfen, and two world events (a goblin raid on the road, a night of the dead in the Wasteland).

### Progression (backlog R-01..R-06)

Resolve C1 first. Then: weapon-family Marks that unlock one move each (idea 11), set bonuses that change play (not only numbers), boss uniques that change how old zones play (Valheim lesson in GAME_DIRECTION), cooking and draughts tied to Maker's Hands, reputation with Hearthfen that unlocks traders and dialogue.

### Multiplayer (backlog Workstream MP) — see §6A

## 6A. Multiplayer and co-op

The owner has made multiplayer a priority: co-op must be harder, not easier, than solo, and four players should have to cooperate to win. The full design is in `Docs/design/MULTIPLAYER_AND_COOP_DIFFICULTY_DESIGN.md`. This section is the summary that governs the roadmap.

### 6A.1 What works today (code reading of `eb6ca56`; no multi-client session was run)

Private invite-code worlds of up to four players; characters and inventories held on the server; shared, server-priced boss health with one-time rewards and protected uniques; shared world gates; door-checked zone changes; server-checked gathering, crafting, shops and quests; zone runners with takeover; remote players that replay whole actions with weapon and armour. Chapter I plays online. **Chapter II is shut online** (`CHAPTER2_ONLINE = false`) because the live database was never migrated to the current seed, which already contains the Chapter II content.

### 6A.2 What is wrong

| Problem | Effect | Fix (design §) |
| --- | --- | --- |
| Peer events trusted: `hit` damage, `parry`, `revive`, `hurt`, hazards, flags, runner claims | A modified client can kill foes, stun-lock bosses, revive anyone, hurt friends, or take over a zone | Receiver rules, sequence numbers, server runner lease, private authenticated channels (§2.3 Stage A) |
| `vm_loot` pays the first member near a spawn, whether or not the foe died or they fought | Free loot farming; partners get no XP or loot | Engagements, server-checked kills, personal rewards (§2.3 Stage B, §5) |
| Boss health scale 0.6–0.65 | Four players kill a boss in 70% of the solo time; bosses split their attacks, so each player takes about a quarter of the damage | Encounter system with the owner's curve (2.0/3.1/4.3), damage multipliers, threat, multi-target and arena attacks, poise, adds, revive pool (§4) |
| Unlimited wakes back into a running boss fight | A party cannot wipe | Downed state, bleed-out, encounter rules (§4.7, §6) |
| Revive is a free 0.9 s action with no server check | No risk, no cost | Server-validated 3–4 s revive with interruption, cooldown and pool (§6) |
| Codex (Marks, Talents, bestiary) only in the browser | Progress does not follow the character to another device; finds, mining walls, naming, bounties are solo-only | Server codex, online versions of those systems (§8) |
| Realtime: public channel; about N² × rate messages per world against a **project-wide** 100/s Free quota | One busy four-player world uses most of the project budget | Per-zone topics, send on change, urgent action starts, rate controller; plan decision D9 (§7) |

### 6A.3 Authority stages

- **Stage A + B (required for the private-world release):** keep Supabase Realtime and Postgres. Make the channel private and authenticated, bind senders to sessions, give runners a server lease, and move every persistent outcome to validated RPCs: kills, rewards, revives, boss parries and HP persistence.
- **Stage C (required before public matchmaking):** an authoritative room host per world, after a costed comparison (task MP-30S, decision D10).

### 6A.4 Production-ready definition

The backlog's **MP release gate** is the definition: Stage A + B, Chapter II online, fair rewards, server revive, the encounter system with measured balance, smooth recoverable sync within quota, every Gate scenario in the test specification, and an accepted 60-minute soak. Four browser windows joining a room is not evidence of readiness.

## 6B. Gameplay, campaign and endgame (third audit)

The third audit (`GAMEPLAY_QUALITY_AUDIT.md`) found that the game's foundations are better than its whole.

**What works:**

- the tone;
- fair, readable combat;
- three distinct bosses;
- Marks;
- NPC reactivity;
- the server rules.

**What holds it back:**

- the last boss of the available campaign (the Grave King) is Finlay's duel recoloured, and the ending shows Finlay's text;
- one moveset for every weapon, and a single-instant hit test;
- no through-line story;
- errand side quests and hard level gates that force grinding;
- uniques obsolete on arrival, and picks that open nothing;
- zones without their own mechanic;
- nothing after the ending;
- co-op that asks for no teamwork.

The design (`GAMEPLAY_EXPERIENCE_AND_CAMPAIGN_DESIGN.md`):

- turns the nine zones into four acts and an epilogue;
- rebuilds the opening (3 taps to control, a cold open that teaches by play);
- gives every weapon family its own moveset;
- assigns enemy roles;
- writes a sheet for each boss and rebuilds the Grave King to the bible;
- gives each region one signature mechanic and three exceptional places instead of a checklist;
- adds reforging so uniques stay relevant, crown sinks, and an ending and epilogue;
- adds an endgame built from rematches, hunts, a dungeon, mastery and hard modes.

Canon additions are separate proposals (P1–P5) for the owner.

**Priority rule.** Gameplay foundations come before content: swept hits, movesets and poise are built first. The Grave King rebuild and the ending are P0 because they are the end of the game players can reach today.

## 7. UI and UX: screen-by-screen

Design system first (U-01): a token sheet (colour, type scale, spacing, radius, motion durations), self-hosted fonts, an icon style guide for painted icons, a focus ring and controller navigation model that every screen uses.

| Screen | Now | Change | Backlog |
| --- | --- | --- | --- |
| Title | Strong painting, static | Three-layer parallax, drifting embers, menu sound; keep it light on phones | U-02 |
| Main menu, character select | Functional lists | Character cards with a 3D portrait render, last played, level, Marks | U-03 |
| Character creator | Colour swatches | Live 3D preview with rotate, body type, face presets, hair, scars; randomise | U-04 |
| Loading | Bar | Zone painting with a rumour or lore line; later the campfire scene (idea 38) | U-05 |
| HUD | Vitals, minimap, objective | Diegetic-leaning: thinner bars, stamina near the character on touch, fade when idle, boss bar with phase pips | U-06 |
| Touch controls | Stick and buttons | Repositionable layout editor, size slider, left-handed mirror, larger hit areas, multi-touch test | U-07 |
| Bag, equipment | Grid and text | Item cards with painted icon, stat deltas against equipped, rotating character preview | U-08 |
| Crafting | List | Recipe book with missing-material highlights and a craft animation | U-09 |
| Journal (quests, Marks, talents, bestiary, Places, bounties, deeds) | Many tabs | Two-level navigation, progress bars, bestiary portraits from in-game renders | U-10 |
| Map | Shrine map | Painted region map with fog of discovery, pins, rumour markers | U-11 |
| Dialogue | Text box | Portrait, name plate, speaker camera, choice wheel on gamepad | U-12 |
| Shops | List | Two-column buy/sell with comparison | U-13 |
| Online worlds, lobby | Forms | Clear world cards, presence dots, copy-code, error states written in plain words | U-14 |
| Settings | Some | Quality tiers with a preview, FPS cap, motion reduction, subtitles, text size, colour-blind tell colours, control remap, haptics toggle | U-15 |
| Death and respawn | Overlay | Short slow fade, what killed you, "Much-Buried" progress | U-16 |
| Rewards | Card | Item reveal with rarity light, Mark rank-up ceremony | U-17 |
| Accessibility pass | Partial aria | Contrast check, focus order, reduced motion, hold-to-toggle options | U-18 |

## 8. Architecture and performance

### 8.1 Architecture (incremental, no rewrite)

`Game.ts` is one 5,377-line closure. Extract systems as they are next touched, behind small interfaces. **Net glue goes first**, because the multiplayer workstream changes it most; then combat resolution, lock-on, player controller, camera, lighting/time of day, codex/marks, shops/dialogue. Each extraction is its own PR with no behaviour change and a Playwright harness run before and after (backlog T-01..T-08).

A line count is not an architecture target. Success means:

- each system has a typed interface and explicit dependencies;
- game logic can be tested in Node without three.js or React (the pattern The Lost Storm uses);
- rendering reads state and does not own it;
- no new feature lands in `Game.ts` once its system exists.

`Game.ts` length is tracked only as a symptom.

### 8.2 Build and download (measured locally, `eb6ca56`)

| Chunk | Size | gzip |
| --- | --- | --- |
| `Game-*.js` | 1,207.7 kB | 352.8 kB (over Vite's 1,200 kB warning) |
| `index-*.js` (UI shell) | 334.9 kB | 102.0 kB |
| `solo-*.js` | 687.7 kB | 165.5 kB |
| PGlite wasm + data | 10.1 MB + 6.3 MB | 3.4 MB (wasm) |
| `public/models` (14 GLB) | 4.5 MB | Meshopt-compressed already |
| `public/art` | 1.4 MB | WebP |
| `dist/` total | 25 MB | — |

### 8.3 Performance budgets (targets, not measurements)

Reference devices to buy or borrow before Phase 1 exits: one mid-range Android (e.g. a 2023 Snapdragon 6-series phone), one older iPhone (iPhone 12 class), one current iPhone, one integrated-GPU laptop, one desktop with a discrete GPU.

| Budget | Phone Low | Phone Medium | Desktop High |
| --- | --- | --- | --- |
| Frame time (30 fps cap on phones, 60 on desktop) | p50 ≤ 30 ms, **p95 ≤ 33.3 ms**, p99 ≤ 50 ms; < 1% of frames over 50 ms | same | p50 ≤ 14 ms, **p95 ≤ 16.7 ms**, p99 ≤ 25 ms |
| Draw calls per view | ≤ 120 | ≤ 180 | ≤ 400 |
| Triangles per view | ≤ 250 k | ≤ 450 k | ≤ 1.5 M |
| Texture memory | ≤ 96 MB | ≤ 160 MB | ≤ 512 MB |
| JS heap after 30 min | ≤ 250 MB, no growth > 10% | ≤ 300 MB | ≤ 600 MB |
| Download before title is interactive | ≤ 600 kB gzip | same | same |
| First playable (4G, cold cache) | ≤ 20 s | ≤ 20 s | ≤ 10 s |
| Zone switch | ≤ 3 s | ≤ 3 s | ≤ 1.5 s |
| Thermal | 20 min play without the auto-downgrade dropping a tier | — | — |

A frame budget only means "holds 30 fps" if the 95th-percentile frame fits in 33.3 ms. The first version of this table allowed 40 ms at p95, which is 25 fps; that is corrected above. On phones the game caps at 30 fps; on desktop it aims at 60.

**Measured against the budgets (V4).** Headless counts are valid. Headless times are not. Times come only from real devices (P0-09, blocked on D6).

| View (Low, 1280×720) | Calls (budget 120) | Triangles (budget 250k) |
| --- | --- | --- |
| Hearthfen square | 254 | 779k |
| Forest edge | 233 | 759k |
| Harrenvale | 221 | 407k |
| Waste | 253 | 335k |
| Mire | 164 | 222k |
| Keep | 146 | 109k |

Every view is over the call budget, and four of six are over the triangle budget. Textures and programs grow with every zone visited and are never released (PERF-03).

**Loading.** Online play needs only the UI shell and the game chunk (~455 kB gzip together). Single player also needs PGlite (3.4 MB gzip wasm plus a 6.3 MB data file), which explains most of the 46 s title-to-play time in the headless run. Measure each step on a phone before changing anything; candidates are:

- prefetch PGlite while the title screen is idle;
- cache it in the service worker (already present);
- show progress per step;
- cut the six taps to a new solo character down to two.

**Real-device testing.**

| Item | Rule |
| --- | --- |
| Reference set | An iPhone 12-class phone in Safari, a current iPhone, a mid-range 2023 Android in Chrome, an integrated-GPU laptop, a discrete-GPU desktop |
| Each run records | Device model, OS and browser versions, tier, room temperature, battery state, and a 60 s `perfLog` |
| Thermal runs | 20 minutes continuous play on each phone, unplugged |
| Remote device farms | Optional only (they cannot show thermal behaviour). The owner's own phones are the primary evidence |

### 8.4 Quality tiers

Keep Low, Medium, High; add **Ultra** for desktop. Every visual task in the backlog states what it does on each tier. Low must keep the grade, the honey light and every boss tell (art bible §26).

## 9. Browser vs Unity: recommendation

| Criterion | A. Continue three.js | B. Unity becomes production | C. Hybrid (web now, Unity later) |
| --- | --- | --- | --- |
| Visual ceiling | Stylised-real with PBR, IBL, CSM, SSAO. No runtime GI, limited post on phones | Higher: URP with baked GI, better shadows, Shader Graph, mature LOD and streaming. On phones, close to A in practice | Both, eventually |
| Gameplay capability | All current systems exist here | None of the content exists here; sim rules exist | Content would be built twice |
| Mobile performance | Browser overhead; Safari WebGL limits; no thermal APIs | Native apps run better on the same phone | — |
| Multiplayer | Working Realms on Supabase | Would need Netcode/UGS rebuild | Two stacks |
| Development cost | Lowest: one codebase, existing agent workflow | Highest: port 9 zones, 4 bosses, UI, saves, backend | Highest overall |
| Asset pipeline | glTF + KTX2 + Meshopt (all standard) | FBX/Prefab; the same source assets in Blender work for both | Shared source assets |
| Maintainability | `Game.ts` is the risk; fixable incrementally | Clean architecture on paper, never compiled | Two codebases |
| Deployment | Vercel, instant, no store review | App Store and Play Store, review cycles, accounts | Both |
| Time to a high-quality result | Months | A year or more before parity | Longest |
| Verified state | Live, played, tested (80 tests) | **Never opened in Unity, never run on a device** | — |

**Recommendation: A now, with a dated re-evaluation gate.** Formally make the web game the production game and freeze the Unity track (keep it in the repo, stop CI from depending on it if it slows work, do not delete). Re-evaluate at the end of Phase 1 using real-device measurements: if the reference mid-range Android cannot hold 30 fps on Medium after the Phase 1 optimisation work, open a costed proposal for option C. Author all new 3D source assets in Blender so they stay usable by either engine. This is decision D2 and needs Charlie's approval.

## 10. Roadmap

### 10.0 V4 stage order (this replaces the phases and workstreams below for ordering)

The work runs in seven stages. Each stage begins once the previous stage's exit criteria hold, except for the parallel tracks named in the backlog stage map (`TRANSFORMATION_BACKLOG.md` Part A.2). That map is the single source of order, and each task's full card is in the backlog.

| Stage | Purpose | Exit criteria (all must hold) | Owner input needed |
| --- | --- | --- | --- |
| **0 — Verification and safety** | Know where we stand; stop regressions | <ul><li>BENCH-01 baseline at all tiers and viewports</li><li>BENCH-02 attribution</li><li>Fonts self-hosted; asset register</li><li>CI on agent branches, with smoke test and save-fixture tests</li><li>E2E-02 fixtures captured from today's build</li><li>Seeded RNG</li><li>MP-T0/T1/T3 baselines; E2E-03 bot baseline; EC-00 simulator in CI</li><li>CP-02, CP-06 and CP-08 merged</li><li>P0-03a evidence filed</li></ul> | P0-03b (merge and branch switch: D3) |
| **1 — Core gameplay foundations** | Combat that reads and feels right | <ul><li>T-01 and T-02 extracted with identical seeded logs</li><li>N-00 and N-02 markers</li><li>CB-01..CB-07 behind flags</li><li>**CB-08 feel gate passed**</li><li>GX-01</li><li>MP-01..03</li></ul> | Charlie plus two testers for CB-08 |
| **2 — Visual foundations** | Within budget, then better-lit | <ul><li>P0-12, G-13 and PERF-03: every benchmark view inside its Low budget in counts</li><li>G-01/G-02 IBL and unified materials</li><li>G-03/G-04 shadows and post per tier</li><li>N-01 locomotion</li><li>Terrain and grass (G-10..G-12)</li><li>Device frame times (P0-09) inside budget</li></ul> | D4, D5 (commissions), D6 (devices) |
| **3 — Enemies and bosses** | Fights that differ | <ul><li>EN-01..EN-03</li><li>BS-00, then BS-01 (Grave King rebuilt), BS-02..BS-05</li><li>CB-09..CB-16</li><li>MP-11..15 and MP-30..34</li><li>Each boss passes its BT set solo and at n = 2 and 4</li></ul> | D15 and D18 for text only |
| **4 — Campaign and world** | A campaign that flows | <ul><li>CP-01, CP-03..CP-05, CP-09/10</li><li>RG-01..04, EX-01..03, EC-02..EC-07</li><li>R-01 (D1)</li><li>MP-10f</li><li>E2E Test A bot completes without a level lock</li></ul> | D1, D14, D16, D17, D19; MP-10f production rollout |
| **5 — Presentation and co-op** | It looks and sounds finished, together | <ul><li>UI (U-01..U-23)</li><li>Audio (AU-01..06), cinematics (C-01..05), effects (F-01..F-09)</li><li>CO-01..07, MP-20..24, MP-50/51</li><li>EG-01..05</li></ul> | D11 final values; human co-op sessions |
| **6 — Full quality verification** | Prove it | <ul><li>E2E-04..09, MP-T4..T6</li><li>PF, VR and AX runs on reference devices</li><li>**Game-complete gate** (backlog Part D)</li></ul> | Human playtesters; acceptance of reports |

**Why this order.**

1. **Measure before optimising, and fix fixtures before changing data.** Stage 0 makes every later claim checkable.
2. **Combat before content.** Every enemy, boss and quest is built on hit detection, timing and poise. Rebuilding them after content exists doubles the work.
3. **Budget recovery before new graphics.** The world is already 2–3× over the Low budget, so new features would make phones worse.
4. **Bosses before campaign rewrites.** The Grave King rebuild changes the ending and the naming system the campaign relies on.

**Multiplayer.** Multiplayer security is not a stage of its own. Its tasks are placed inside Stages 0–5 so that authority is in place before the rewards and co-op content that depend on it.

The material below (§10 phases, the week-by-week order of work) is the V3 plan, retained for history. Where it conflicts with §10.0, §10.0 wins.

### 10.1 V3 phases and order of work (history)

Revised after the owner's review. Phases follow dependencies; **multiplayer is a workstream from Phase 0 onwards**, not a late phase. Each phase lists its exit criteria; the backlog lists the tasks.

| Phase / workstream | Theme | Exit criteria (all must hold) |
| --- | --- | --- |
| **0 — Foundations** (2–3 weeks) | Authority, measurement, safety nets | D1–D4, D8, D9, D11–D14 decided and recorded; README and governing docs say the web game is production; PR #1 has a green CI run and harness evidence on its head (P0-03a), is merged, and production deploys from `main` with identical output (P0-03b); `THIRD_PARTY_NOTICES.md` covers every shipped asset; smoke test in CI; performance HUD recorded on at least two real phones; budgets table filled with real baselines; **MP-T0..T3 done and the multiplayer baseline report filed** |
| **MP — Multiplayer workstream** (starts in Phase 0; release gate targeted at the end of Phase 2, about 12–16 weeks) | Secure, fair, harder-together co-op | The **MP release gate** in the backlog: Stage A + B security, Chapter II online, personal rewards, server revive, encounter scaling with measured balance, sync within quota, all Gate scenarios, accepted soak |
| **G — Gameplay workstream** (starts in Phase 0; runs to the end) | A coherent campaign that plays well | G0 quick fixes and save fixtures first; combat foundations before new content; Grave King rebuild and ending; regions, quests, economy, endgame; the backlog's **game-complete gate** |
| **1 — Rendering and asset foundation** (6–8 weeks) | Make the world light correctly and cheaply | IBL, PBR world materials, CSM, Medium post, splat terrain, grass in all outdoor zones, LODs and culling on; Hearthfen inside the phone Medium budget on the reference Android; KTX2 pipeline live; asset licence check in CI; before/after screenshot set for all 13 harness views |
| **2 — Character, animation and combat** (8–10 weeks) | Make fighting feel weighty | Shared humanoid rig with blended locomotion; swept hit detection; 3 weapon movesets; poise and stagger (shared with MP-32); directional reactions; Cookie and Boe re-presented with intros and co-op mechanics (MP-33); extracted systems meet the §8.1 criteria; harness fights all four bosses to the kill solo and with four bots |
| **3 — Interface** (4–6 weeks, can overlap Phase 2) | Premium UI on phone, pad and desktop | Design system shipped; every screen in §7 redone, including party frame, downed and revive UI; controller can reach every control; touch layout editor; accessibility checklist passed; screenshots at 390x844, 844x390, 1280x720, 1920x1080 |
| **4 — World and content density** (8+ weeks) | Reward leaving the road | Modular building kit and rock/tree sets in every outdoor zone; one hidden place, one mini-boss, one puzzle, one landmark per zone, all working online; interiors lit to plan; weather in three zones; two world events that scale with the party |
| **5 — Co-op content and Stage C study** (6+ weeks) | Things you can only do together | Co-op doors, the Long Night, the Twin Wardens, roles from Marks; Stage C cost study delivered; public matchmaking only if the owner approves Stage C and its tests pass |
| **6 — Production quality** (ongoing) | Prove it | Real-device test matrix passed; error reporting live; crash-free sessions ≥ 99%; performance budgets met on all tiers; multiplayer nightly suite green; release checklist used for every deploy |

**Workstream G (gameplay)** runs alongside rendering from Phase 0. Its tasks are in the backlog (G0–G8), and its gate is the backlog's **game-complete gate**.

**The exact order Devin works in:**

1. **Weeks 1–2 (no owner input needed).**
   - **Safety nets:** P0-04 to P0-08, P0-11 to P0-13.
   - **Baselines:**
     - MP-T0, MP-T1, MP-T3;
     - E2E-01 and **E2E-02 (capture save fixtures from today's build before any gameplay change)**;
     - E2E-03 (bot campaign baseline).
   - **Quick fixes:** CP-02 (ending text), CP-06 (NPC names), CP-08 (soft level gates), EC-01 (iron pick).
2. **Weeks 2–3.**
   - P0-03a then P0-03b/c: merge PR #1 **only with green CI on its head, harness evidence and owner approval**.
   - MP-01 to MP-03 (receiver rules, sequence numbers, runner lease).
   - MP-10a (live database inventory, read-only, owner-assisted).
3. **Weeks 3–8.**
   - **Foundations:** T-01 (net glue), T-02 (combat extraction), then K-01/N-02 (swept hits), K-02 (movesets), K-03 (poise), N-01 (locomotion).
   - **Rendering in parallel:** G-01 (IBL) and G-02 (materials).
   - **Multiplayer:** MP-04 to MP-08 (Stage A + B), MP-10b–e (Chapter II rehearsal), MP-11 to MP-15 (rewards, revive, quest credit).
4. **Weeks 8–14.**
   - **Bosses:** BS-01 (Grave King rebuild), then CP-01 (ending and epilogue).
   - **Encounters:** MP-30 to MP-34 (encounter system and co-op mechanics, sharing poise with K-03).
   - **Enemies:** EN-01, EN-02.
   - **Opening:** CP-09 and CP-10.
   - **Co-op campaign:** CO-01 to CO-06.
   - **Chapter II online:** MP-10f (production rollout) once the owner approves.
5. **Weeks 14–22.**
   - **Campaign content:** CP-03 to CP-05 (quest rewrites with save mapping, side stories), RG-01 to RG-04 (regional mechanics), EX-01 (exceptional places), EC-02 to EC-06 (equipment, reforging, sinks, Disciplines).
   - **Boss upgrades:** BS-02 to BS-05.
   - **Interface:** the Phase 3 UI screens.
   - **Multiplayer release:** MP-50/51 (balance with humans), MP-20 to MP-24 (sync), then the MP-T5 soak → **multiplayer release gate**.
6. **Weeks 22+.**
   - **Endgame:** EG-01 to EG-05, EX-02, EX-03.
   - **Rendering and art** as the asset pipeline delivers.
   - **Tests:** E2E-05 to E2E-09, then human full runs → **game-complete gate**.

The week numbers assume one autonomous agent plus owner availability for decisions and playtests. Art commissions run in parallel and gate only the A-* tasks.

## 11. Decision register (V4: replaces the V3 §11 and §11B)

**Status of every decision below: unapproved.**

- No decision in this register has been approved by the owner. Planning documents must not treat a recommendation as approval.
- Each row lists the tasks that cannot start until the decision is made, and the work that can continue meanwhile.
- When the owner decides, P0-02 records the outcome, the date and the reason in `Docs/programme/DECISIONS.md`. This table is then updated with a link.

| ID | Decision | Options | Recommendation | Benefits / drawbacks of the recommendation | Blocks | Can continue without it |
| --- | --- | --- | --- | --- | --- | --- |
| D1 | Marks and Talents | (a) keep both; (b) remove Talents; (c) evidence-gated "Disciplines" | (c) | + keeps one identity layer (Marks) and gives levels meaning; − migration of existing Talent picks (quest map §8) | R-01 (and R-02, which depends on it) | All of Stages 0–3 |
| D2 | Production platform | Web now / Unity / hybrid (§9) | Web; freeze Unity; re-evaluate after Stage 2 | + no rewrite, phones already work; − ceiling on very high-end visuals | P0-01 (README wording) | Everything else (all work is web either way) |
| D3 | Branches | (a) merge PR #1 and deploy production from `main`; (b) keep deploying from the Devin branch | (a), only after P0-03a evidence | + reviewable history, previews per PR; − a production branch switch (owner action in Vercel) | P0-03b, P0-03c | All other tasks, which are based on `devin/veyrmarch-overhaul` until then |
| D4 | Character art direction | (a) KayKit proportions + amend bible; (b) custom stylised-real base mesh | (b) for player and named NPCs; KayKit for crowds | + identity and a premium look; − cost and a rig migration (graphics spec §2) | A-01..A-03, G-14 | N-00..N-02, CB-*, all of Stage 0–1 (KayKit rig is the shared skeleton either way) |
| D5 | Art budget | £0 / modest commissions / outsourced team | Modest: player base mesh and rig first; boss models only after their mechanics are playable with placeholders | + biggest visual gain per pound; − real money (amount unquoted) | A-02, A-03, A-05..A-08 | BS-00..BS-05 with placeholders, all code |
| D6 | Reference devices | Buy / borrow / none | Borrow or buy the five in §8.3 | + the only valid performance evidence; − cost or availability | P0-09, PF device runs, Stage 2 performance exit, game-complete gate item 6 | BENCH-01/02 counts, all optimisation tasks (verified later) |
| D7 | Error reporting | Sentry free / self-hosted / none | Sentry free tier, no personal data, opt-out | + crash visibility; − a third-party processor (privacy notice) | P0-10 | Everything else |
| D8 | Realtime identity | (a) anonymous sign-in; (b) minted JWT; (c) stay public | Spike first (MP-04), then (a) or (b); never (c) | + private channels possible; − auth migration risk for existing device keys | MP-04 onward (Stage A identity) | MP-T0..T3, MP-01..03 |
| D9 | Supabase plan and test project | Free / Pro | Separate free test project now; Pro before more than one simultaneous four-player world | + quota headroom; − monthly cost | MP-T2 (test project), MP release gate | Local realm tests |
| D10 | Stage C authoritative host | Durable Objects / Node service / none yet | None yet; decide after the MP-30S cost study | + avoids cost before need; − client-runner trust limits stay (MP design §2.0) | Public matchmaking | Private-world co-op |
| D11 | Co-op numbers | Config A (hp 1.0/2.0/3.1/4.3, dmg 1.0/1.10/1.20/1.30) and Config B (hp 1.0/1.8/2.6/3.4) | Implement A as default data; test A and B in MP-51 | + measured choice; − two playtest rounds | Final values (MP-51) | MP-30..34 with Config A |
| D12 | Revive rules | MP design §6 table / variations | Approve as starting data | + clear rules; − tuning later | MP-12 final values | MP-12 with the table as data |
| D13 | HP persistence | Full reset per session / bounded persistence | Bounded persistence (MP design §2.3 B) | + no free heals, no client-written HP; − more server code | MP-06 | Everything else |
| D14 | Chapter II online scope | Wait for naming online / ship without it | Ship Chapter II first behind the flag; naming online (MP-10d) required before Act IV online, because BS-01 uses naming | + earlier Chapter II; − two rollouts | MP-10f scope | MP-10a..e |
| D15 | Finlay vs Finster (canon) | P1: Finlay *is* Finster / rename / keep both | P1 | + reconciles bible and game; − new lore (needs owner approval) | BS-04 ending text, related dialogue | BS-04 mechanics, using the current kneel ending |
| D16 | Campaign order | Accept shipped order (Boe on the critical path, no Black Knight or Mire Mother) / restore bible order | Accept the shipped order; Black Knight's oath as a Keep side story | + no quest rewrite on the main path; − bible divergence recorded | CP-04 | All other CP tasks |
| D17 | Ending/epilogue and telemetry | Approve campaign §8 ending; approve opt-in telemetry | Approve both | + a real ending; measured balance; − new narrative; privacy review | CP-01, E2E-08 | CP-02 interim text, all combat and boss work |
| D18 | Canon proposals P2–P5 | Approve / reject each | Owner's call; none is required for mechanics | + richer story; − new lore | Specific dialogue lines in BS-01 (last line), BS-03 ending, CP-05 | All mechanics; placeholders use existing text |
| D19 | Cuts and simplifications | Bounties → Hunts, errands cut, Iron Pick off sale, no free jump, three status effects | Approve | + less, better content; − removes existing features players may use | EC-01 (Iron Pick off sale), EC-02 (Hunts), errand removal, status-effect cut | Everything else; GX-01 adds no jump either way |

**Approval rule for this programme.** The following need the owner's explicit written approval in `DECISIONS.md` before any task that depends on them starts:

- canon proposals and new lore (D15–D18);
- paid commissions (D5, D6);
- telemetry (D17);
- production database changes (MP-10f);
- public matchmaking (D10);
- significant architectural changes (D2, D8, D10).

Silence is not approval.

## 11A. Risks and dependencies

| Risk | Likelihood | Impact | Mitigation |
| --- | --- | --- | --- |
| Live database differs from the repository's assumptions | Medium | High (failed migration) | Read-only inventory first (MP-10a); live-schema fixture; test project rehearsal; backup; capability flag for rollback |
| Realtime quota hit with several worlds | High on Free | Disconnects for everyone | Rate controller, per-zone topics, D9 |
| Supabase Auth migration breaks existing device keys | Medium | High (players lose access) | Link, never re-key; fixture test with old keys; staged rollout |
| Co-op mechanics make solo worse by accident | Medium | High | Every mechanic gated on `n_locked ≥ 2`; MPT-26 bit-identical solo test |
| Four SwiftShader browsers too slow for CI | High | Medium | Render-light test mode; split scenarios; nightly rather than per-PR for long ones |
| Balance needs real players | Certain | Medium | Owner's sessions with friends (MP-51); numbers are data |
| PR #1 merged without evidence | Low after P0-03a | High | Green CI + harness on the PR head; recorded rollback deployment |
| Art budget not approved | Medium | High for Phase 2 | Specs and pipeline ready; KayKit fallback |
| No reference phones | Medium | High | D6; no performance claim without them |
| Quest rewrites strand in-progress saves | Medium | High | E2E-02 fixtures captured before any change; mapping tables; E2E Test B on every PR |
| Combat rebuild makes the game worse before it gets better | Medium | High | Movesets behind a feature flag until human feel tests pass; old moveset kept as fallback |
| Canon proposals rejected late | Low | Medium | All canon additions isolated in data and dialogue; BS-01 does not depend on P2 |
| Scope: too much content | High | High | The game-complete gate is the scope; anything not on it waits |

**Dependency chain (critical path).** D8/D9 → MP-T2 → MP-04. MP-T0 → MP-01..03 → MP-11/12 → MP-30 → MP-31..34 → MP-50/51 → MP-T5 → multiplayer release. MP-10a → MP-10b..e → MP-10f (Chapter II online). P0-06/07 → P0-03a → P0-03b → every later PR.

## 12. What the player will notice, phase by phase

- **Phase 0:** nothing visible, except fewer regressions.
- **Phase 1:** light that wraps around objects, shiny wet stone and dull wood that look different, mid-distance shadows, meadows everywhere, smoother play on phones.
- **Phase 2:** a character who looks like a person, sword swings that connect where the blade is, foes that reel, bosses that make an entrance.
- **Phase 3:** menus that feel like a premium game, a pad that works everywhere, touch controls placed where your thumbs are.
- **Phase 4:** a reason to leave the road in every zone.
- **Multiplayer workstream:** friends can finish the whole game together, bosses fight back harder when four arrive, rescuing a friend is a tense moment, everyone is rewarded for helping.
- **Phase 5:** things you can only do with a friend.
- **Phase 6:** it just works.

## 13. Technical corrections (all revisions)

| Topic | First version | Corrected |
| --- | --- | --- |
| Frame-time targets | "30 fps, p95 < 40 ms" (inconsistent: 40 ms is 25 fps) | p95 ≤ 33.3 ms for 30 fps; p95 ≤ 16.7 ms for 60 fps (§8.3) |
| PR #1 | "Merge PR #1" as one step | Evidence first (green CI on the head, harness logs, rollback id), then fast-forward merge, then the owner switches the production branch, then branch protection (P0-03a/b/c) |
| CI | Not examined in detail | Pushes to `devin/**` do not trigger CI (only PR events do, and their results are unrecorded); push triggers added (P0-07); multiplayer suites wired (MP-T4) |
| Animated model culling | "Expand bounds by 30%" | Precomputed per-template bounds from sampled clip poses (P0-12) |
| Animation markers | "Markers in clip names or glTF extras" | Sidecar `clips.json` written by a Blender script; glTF has no standard event field (N-02, pipeline doc §5) |
| `Game.ts` < 2,000 lines | Treated as an architecture target | Replaced by interface and testability criteria (§8.1) |
| Asset licensing | KayKit and Quaternius noted | Also: generated art provenance, and the music, fonts and sounds in the same register; CI check blocks unregistered files (P0-04, P0-14) |
| Mobile loading | Budget only | Breakdown and candidate fixes; measurement first (§8.3) |
| Real-device testing | Device list | Matrix, recorded fields, thermal runs, farm caveat (§8.3) |
| Multiplayer | One paragraph, Phase 5 | Full design, test specification, workstream from Phase 0, release gate (§6A) |
| Material counts (V4) | 71/16/21/30 | 56 Lambert / 15 Phong / 13 Standard / 24 Basic constructions; V3 counted mentions (§2.2) |
| Renderer baseline (V4) | "~250 calls / ~740k" and "119 / 303k" quoted as if the same scene | Two different scenes; one named benchmark (`Docs/perf/BENCH_BASELINE_2026-11-29.md`) |
| Movement targets (V4) | Campaign §6.1 targets of 2.2 / 5.2 / 7.0 m/s | Withdrawn; the code is walk 4.2, sprint 6.4, cap 7 (`content.ts`) and V4 tunes around it (gameplay design §13.1) |
| Main path level (V4) | "Ends at 17–19" | Simulated 18–20 on the main path (k = 0.5–1); `q_wasteland` gate missed by 263 XP (quest map §5.1) |
| Damage authority (V4) | MP design §4.3 implied server-priced damage for all foes | Only bosses are server-priced today; the authority matrix (MP design §12) gives the exact state per outcome |
| Grave King (V4) | "Re-skin" | `graveking.ts` constructs a `Finlay`; BS-01 is a new class with its own state machine |
| Zone memory (V4) | Not examined | Textures and programs grow across zones with no unload; PERF-03 |

## 14. Change log

- 29 Nov 2026: first version.
- 29 Nov 2026 (revision): §6A added; §8.1, §8.3, §10, §11 revised; §11A, §13 added.
- 29 Nov 2026 (third audit): §6B, §11B added; §10 order of work rewritten around Workstream G; risks extended; four new documents.
- 29 Nov 2026 (V4):
  - §0 V4 note.
  - §2.2 material counts corrected, and the measured benchmark added.
  - §8.3 measured-against-budget table.
  - §10.0 stage order added; the phases are retained as history.
  - §11 and §11B merged into one decision register, with every decision unapproved.
  - §13 V4 corrections.
  - New documents: `DEVIN_V4_HANDOVER.md` and `Docs/perf/BENCH_BASELINE_2026-11-29.md`.
