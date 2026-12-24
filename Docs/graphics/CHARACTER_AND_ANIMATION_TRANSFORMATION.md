# Veyrmarch — Character and Animation Transformation (V6)

**Status: authoritative character, creature, animation and cinematic plan from 29 November 2026.** Part of the V6 graphics package. Builds on `Docs/art/ASSET_AND_GRAPHICS_PIPELINE.md` §2–§3 and §5 (V5 briefs, NPC tiers, KayKit migration) and on `Docs/art/ART_DIRECTION_BIBLE.md` §11–§17 (character, NPC, boss and creature canon). Where V5 assumed "stylised-real" proportions or KayKit clip reuse, this document overrides it (D22).

---

> **The player is done (24 Dec 2026).** Where the tables below speak of the player as a KayKit body, or of a base still to be made, they describe the state of November. The player's five bodies, nine suits and their skeleton: `Docs/art/CHARACTER_PIPELINE.md`.
> NPCs, creatures and bosses are not covered by that work.

## 1. What exists (Measured)

Veyrmarch has **two** character systems, and both produce chibi results:

| System | Where | Used for | Look |
| --- | --- | --- | --- |
| KayKit GLBs (`ModelActor`, `AnimationMixer`) | `engine/models.ts` (`dressAdventurer`, `poseAdventurer`), `play/mobs.ts` ≈ 702 | Player, armoured humanoids, skeletons (incl. the Grave King), Quaternius animals | Big heads, mitten hands, ≈ 6k tris, palette textures; 18/13 clips on a 41-joint rig |
| Procedural rigs (code-built) | `engine/rig.ts` (`buildHuman`, `buildQuad`, `buildCookie`, `buildRockingHorse`), `play/bosses/boe.ts`, `play/bosses/finlay.ts` | Villagers, goblins, redcaps, toy soldiers, Finlay, Cookie, Boe, rocking horse; fallbacks while GLBs load | Primitive parts rigidly bound to bones; every pose computed in code (`poseHuman`, `poseQuad`, …); `headScale` up to 1.4 |

Animation today: KayKit clips through `AnimationMixer` for GLB actors; hand-written procedural poses for code rigs; a rim-light patch on character materials (`rimmed`). There is no motion capture, no root motion, no foot IK (V5 N-05 planned), no facial animation.

---

## 2. Decisions per asset group

| Group | Reuse | Rework | Retexture | Re-rig | Replace | Create |
| --- | --- | --- | --- | --- | --- | --- |
| Player | Gameplay sockets, equipment slot logic, `HumanLike` pose inputs | `dressAdventurer` → modular realistic outfit assembly | — | — | KayKit bodies | Realistic base (male/female), 8 heads, 6 hair sets |
| Named NPCs (Tanic, Mara, Elspeth, Voss, Phem, Caldus, Odo…) | Schedules, dialogue anchors | NPC look definitions → base + head + costume ids | — | — | `buildHuman` primitives | Unique head + signature costume piece each (V5 §3 tiers) |
| Crowd | Role/prop rules (V5 §3) | Randomiser | — | — | `buildHuman` primitives | Regional costume sets (3 per region) on the base |
| Soldiers/knights | Combat AI | — | — | — | KayKit knights/barbarians | Footman, archer, black-plate knight on the base |
| Goblins, redcaps | AI | — | — | — | `buildHuman` with `headScale` | Gaunt, long-limbed fae creatures (bible §17) on a creature rig |
| Toy soldiers, rocking horse | AI | — | — | — | Primitives | Authored antique toys (carved, painted, worn) |
| Undead | AI | — | — | — | KayKit skeletons | Skeleton soldier, ghoul, revenant knight |
| Wolves, hounds | AI, `quad` flag | — | — | — | Quaternius / `buildQuad` | Realistic canine base + 3 variants (wolf, black wolf, kennel hound) |
| Deer, stag, horse | AI | — | — | — | Quaternius | Realistic set (lower priority) |
| Bosses | Mechanics, phases, arena logic | Boss visuals code (`play/bosses/*`) to attach authored models | — | — | All four | §5 briefs |

---

## 3. The realistic human base (brief GX-D01)

Extends V5 §2 (player brief). Changes are in **bold**.

| Requirement | Specification |
| --- | --- |
| Proportions | **7.5 heads, real hand size** (the bible's "slightly larger hands" is dropped — it is part of the toy read) |
| Bodies | Male 1.78 m, female 1.68 m, + a broad blend shape |
| Triangles | LOD0 14–16k (body + head + base clothes), LOD1 7k, LOD2 3k (> 25 m), LOD3 1k (> 60 m crowd) |
| Head | Separate mesh 3–4k tris; **realistic face** with pores in the normal map, eye shader with a wet layer on High, blend shapes: blink, jaw open, brow down, smile, wince |
| Hair | Hair cards with alpha-to-coverage on Medium+, alpha-test on Low; 6 styles + beards (4) |
| Textures | 2048 atlas High / 1024 Medium / 512 Low: albedo, normal, ORM; **skin with a cheap wrap-lighting term on High** (no true SSS) |
| Skeleton | **Standard humanoid, ≈ 60 joints** incl. twist bones and cloak ×3; KayKit joint names kept as **aliases** in code so gameplay sockets (`handslot.l/.r`) resolve; **KayKit clips not used on this body** |
| Clothing | Modular per slot (head, torso, hands, legs, feet, cloak, belt), masks hide body under armour; **layering rule: linen → wool/leather → mail/plate → cloak** |
| Cloth | Cloak and tabard as a 3-bone chain with spring simulation on High (code, not physics engine) |
| Export | glTF 2.0, meshopt, KTX2 textures, one skin, animations in separate GLBs |

---

## 4. Families and per-asset briefs

| Brief | Silhouette and read | Materials | Budget |
| --- | --- | --- | --- |
| **Villager (crowd)** | Working clothes, one role prop (V5 rule) | Wool, linen, leather, mud | 8–10k, shared regional atlas |
| **Town guard** | Kettle hat, gambeson, spear | Quilted linen, iron | 10–12k |
| **Black-plate knight** | Tall, angular plate, closed helm | Blackened steel, cloth | 12–14k |
| **Goblin (fae)** | Thin, long fingers, too-wide mouth; not cute | Grey-green skin, rags, bone | 8–10k |
| **Redcap** | Taller goblin, the blood-red cap as the only saturated colour | As goblin + wet red felt | 9–11k |
| **Toy soldier** | A carved, painted wooden soldier at child height, joints visible, paint flaking | Lacquered wood, tin | 4–6k |
| **Rocking horse** | Carved horse on curved runners, glass eyes, horsehair mane | Painted wood, horsehair, iron | 6–8k |
| **Skeleton soldier** | Real anatomy, scraps of mail, cloth rot | Bone, rusted iron, rag | 8–10k |
| **Ghoul** | Hunched, long arms, dried skin over bone | Leathery skin, dirt | 9–11k |
| **Revenant knight** | Plate over bone, glowing seal-light in the visor slit | Grave iron, bone | 12–14k |
| **Wolf** | Real grey wolf, slightly large, ragged winter coat | Fur cards over a short-hair base | 8–10k |
| **Kennel hound** | Mastiff-type, scarred, collar with bell | Short fur, leather, iron | 8–10k |

---

## 5. Bosses

### 5.1 Cookie (Cookie's Castle, `castle`)
- **Canon:** a penguin (`buildCookie()` has beak and flippers; the bible's "penguin rhyme"), queen of a giant nursery.
- **Brief:** a **giant, century-old penguin plush**, 4 m tall, stitched and re-stitched, one button eye replaced by a darker one, stuffing escaping at a seam, felt worn shiny where small hands held it. It moves like a heavy puppet. It must be **unsettling, not cute** — the bible's "nursery rhyme that curdles".
- **Materials:** felt and velvet (sheen), thread, button (glossy), dust.
- **Budget:** 18–24k tris; 2048 atlas.
- **Animation:** waddle with too much weight; flipper slams; a head tilt that goes too far.

### 5.2 Boe, the Collared Hound (`kennel`)
- **Canon:** a real cocker spaniel, red collar; ear-wings in phase 3 (V5 §1.4).
- **Brief:** a **cocker spaniel enlarged to horse size**, coat matted and dirty, long ears heavy with filth, the red collar cutting into the neck with a brass bell; phase 3: the ears split into membranous wings. Pity first, dread second.
- **Materials:** fur cards over a short-hair base (High), shell fur off on Low; leather, brass.
- **Budget:** 20–28k tris.
- **Animation:** dog body language — play-bow before a charge, whimper on stagger.

### 5.3 Finlay, Captain of the March (`keep`)
- **Canon:** stocky, blonde, field-captain black plate, long sword, no shield; helm off in phase 2; Finlay *is* Finster (D15 recommendation).
- **Brief:** a real man in his forties, broad, weathered, blonde hair plastered by rain; black plate with field repairs, a captain's sash; long sword with a worn grip. Phase 2: helm off, face visible — this is a character moment, so the face is the highest-detail head in the game after the player.
- **Budget:** 20–26k tris.
- **Animation:** captured longsword set (German school stances read well), a measured, economical fighter.

### 5.4 The Grave King (`citadel`) — the distinctive final boss
- **Canon:** tall crowned skeleton king in rotted gold and green; sceptre and Grave Blade; a cloak of names (V5 §1.4; bible §16).
- **Why today fails:** a chibi skeleton scaled ×2.35 with a toy crown is the least threatening silhouette in the game.
- **Brief (concept first, owner approval of concept before modelling — D27):**
  - **Height 2.6 m**, gaunt, very long arms; the skeleton is not clean — dried sinew, gold wire binding broken bones together where a court once preserved him.
  - **The crown is fused to the skull**, its points grown long like antlers of gold, cracked and green with verdigris.
  - **The cloak of names:** dozens of cloth strips sewn together, each stitched with a name, trailing 3 m behind; names catch the cold light. On Ultra it is simulated; on Low it is a skinned chain.
  - **Grave iron** greaves and a gorget, bone rivets.
  - **Sceptre** of a femur capped in gold; **the Grave Blade**, a long, notched, green-black sword.
  - **Light:** cold seal-light in the eye sockets and through the ribs; the only strong colour in the arena.
- **Budget:** 30–35k tris, 2 × 2048 atlases; cloak a separate mesh.
- **Animation:** slow, regal, then terrifyingly fast in phase 2; a signature "kneel" that the arena's dead echo ("Kneel. Everyone does, in the end.").
- **Arena:** the throne rebuilt as a throne of interlocked grave markers; the hall lined with kneeling dead (static meshes).

---

## 6. Animation plan

| Layer | Today | Target | Source (D25) |
| --- | --- | --- | --- |
| Locomotion | KayKit walk/run; code poses | Idle variants, walk, jog, run, sprint, **starts/stops, turn-in-place, pivots**, crouch, swim/wade (mire) — blended by speed and turn rate | Mocap library (A1) |
| Feet | Slide on slopes | Two-bone foot IK on terrain (V5 N-05) | Code |
| Combat | 4 1H attacks, chop, block, dodge, hit, death | Sword-and-board set (3-hit chain, heavy, block, parry, roll, hit reacts from 4 directions, stagger, deaths) + two-hand set + unarmed | Mocap library (A1) + own capture (A3) for signature moves |
| Hit reaction | Clip | Clip + additive procedural flinch (keeps V5 N-02/N-03 intent) | Code |
| NPC life | Static/procedural | Idle sets per role (hammering, sweeping, talking), schedule transitions | Mocap library |
| Creatures | Quaternius clips / code | Canine set (trot, gallop, lunge, bite, bow, howl), undead set | Commission (A4) or library |
| Faces | None | Blink, look-at, jaw on barks | Blend shapes + code |
| Cloth/hair | None | Spring chains on cloaks, hair, banners | Code |
| Root motion | No | Root motion for attacks and dodges with gameplay-authoritative distance (gameplay values unchanged — combat contract from Stage 1) | Pipeline |

**Rule:** gameplay timings (wind-up, active, recovery frames) are owned by the combat data (V5 Stage 1). New clips are retimed to match those windows — graphics never changes combat balance.

---

## 7. Cinematics

V5 §1.5 cinematic language stays (2–4 s shots, slow dolly, low angle for bosses, letterbox, skippable). V6 adds:

| Item | Target |
| --- | --- |
| Boss introductions (4) | Authored camera paths with 3–5 shots each, a lighting cue, and the boss's signature animation; in-engine, real-time |
| Region arrivals (9) | A 4–6 s establishing shot on first arrival (letterboxed), then control returns |
| Title scene | In-engine Hearthfen at dawn replacing the static key art (after Phase D) |
| Dialogue framing | Over-the-shoulder two-shots for named NPCs; depth of field on High |
| Tooling | A JSON camera-path format (`{ t, pos, target, fov, ease }[]`) editable with a debug fly camera and exported from the browser — no external tool |

---

## 8. Order

1. Base body + rig + locomotion set (vertical slice: the player in Hearthfen).
2. Crowd + named NPCs for Hearthfen and Harrenvale.
3. Wolves/hounds (first combat foes).
4. Finlay and the Grave King (human bosses, highest visibility).
5. Cookie, Boe, toys, goblins, undead.
6. Animals, faces, cinematics polish.
