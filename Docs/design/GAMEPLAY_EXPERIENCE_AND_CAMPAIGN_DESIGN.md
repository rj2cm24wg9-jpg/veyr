# Veyrmarch gameplay experience and campaign design

Written 29 November 2026 from production commit `eb6ca56`. **V5 (same day): §13 is the authoritative implementation specification** and wins wherever §1–§12 differ. §9A says which story content is approved and which is gated. V4's §13 is in git history only. Evidence and current-state ratings are in `Docs/programme/GAMEPLAY_QUALITY_AUDIT.md`. Quests, flags, NPCs, resources and economy are in `Docs/design/QUEST_NARRATIVE_AND_PROGRESSION_MAP.md`. Co-op rules are in `Docs/design/MULTIPLAYER_AND_COOP_DIFFICULTY_DESIGN.md`.

**Status of this document.** This is the target design. Every number is **starting data** for tuning, not a promise. Anything that adds to canon is marked **[Proposal — owner approval]** and is collected in §9; §9A classifies every lore-bearing element. Everything else uses the bible, the shipped quests and NPC lines, or both.

## 0. Rules this design follows

1. **Build on what ships.** Nine zones, four bosses, 18 quests, ~45 NPCs, Marks, the quest engine and the server rules all stay. Saves never lose anything (§12).
2. **Fewer, better.** Every addition must change how the player plays, feels or decides. A feature that adds only a counter or a chest is cut.
3. **Teach through play.** One new idea at a time, introduced by a situation that needs it, then tested by a later situation that assumes it.
4. **Every reward has a job.** A weapon is either a new way to fight or a key to a place; a material either opens a recipe the player wants or it does not exist.
5. **Solo first, co-op richer.** Every step works alone. In a party, the same step asks for teamwork, not just more damage (MP design §4).
6. **No manipulation.** No timers that punish absence, no daily logins, no loot boxes, no streaks.

## 1. Campaign structure

The shipped zones, gates and quests define four acts and an epilogue. The names are presentational; they replace nothing in data.

| Act | Zones | Main quests (ids) | Warden / boss | Emotional note (bible §3.4) | Player's power fantasy |
| --- | --- | --- | --- | --- | --- |
| **I. The Unmarked** | Hearthfen and the Giant Forest (`over`), Cookie's Castle (`castle`) | `q_bell`, `q_cookie` | Cookie | Wonder, then a nursery rhyme that curdles | Nobody with a stick → someone the village leans on |
| **II. The Kingdom's Debts** | Harrenvale and the Kingdom (`kingdom`), the Hunting Grounds (`hunt`), the Royal Kennels (`kennel`) | `q_gate`, `q_collar` (+ `q_oath`) | Boe | Order, and rot beneath it | A blade the Castellan has to take seriously |
| **III. The Captain** | The Dark Mire (`mire`), the Black Keep (`keep`) | `q_causeway`, `q_keep` | Finlay | Pity, then fury | Someone who can stand in front of a captain of the March |
| **IV. The Roll of the Dead** | The Undead Wasteland (`waste`), the Dead Citadel (`citadel`) | `q_wasteland` (+ `q_last_rites`) | The Grave King | Grief | The one who lays the March to rest |
| **Epilogue: the Salt Road** | Hearthfen and the whole map | `q_epilogue` (new) | — | Relief, and the next horizon | The continent knows your name |

**Length target** (to be measured in the end-to-end tests, not promised):

| Path | Hours |
| --- | --- |
| Main path | 6–8 |
| With the authored side stories and exceptional places | 10–14 |
| Mastery endgame (§10) | 15–25 more |

## 2. Stage A — First launch

**Goal.** A new player is controlling a character in the world within **90 seconds** of first opening the page (today: about 46 s of loading in the headless test, plus six menu taps; measured times come from P0-09).

| Step | Now | Target |
| --- | --- | --- |
| 1. Page opens | Static key art, three buttons | Key art with slow parallax and embers (U-02). The menu music starts on the first tap (browsers block autoplay). The single-player database begins downloading **immediately in the background** |
| 2. Main choice | Play (online) / Single Player / Settings | **Begin** (single player, the default) · **Play with friends** · Settings. "Play" is renamed: new players read it as "start the game" |
| 3. Character | New Character → creator | Creator opens straight away for a first-time player. Body, skin, hair, scars (Marks are earned, not chosen; the bible's "marks" slot becomes **old scars**, cosmetic) and a name. The 3D preview turns with a drag. One **Begin** button |
| 4. World | Continue → New World → Create | Removed for the first character: the game creates "Your world" silently. Worlds appear as a choice from the second character onward |
| 5. Load | Bar | The cold open loads first (the Kingsroad slice, small); Hearthfen streams in during it |
| **Taps from title to control** | 6 | **3** (Begin → name → Begin) |

**Online first launch.** Play with friends → Create a world → choose or create a character → world code shown with a Share button. A friend's flow: open link (the code is in the URL) → choose or create a character → in. Codes still work by hand.

## 3. Stage B — The first ten minutes

The shipped cold open becomes the hook, and the first Hearthfen loop becomes a sequence where every minute adds one thing.

| Minute | What happens | What the player does | What they learn | Existing pieces used |
| --- | --- | --- | --- | --- |
| 0:00 | Black. A bell, far away. Text, one line: *"The March remembers everyone it sealed in. Not you."* Fade into rain on the Kingsroad at night. The player stands among dead soldiers in black plate, holding a dead man's sword | Move (left stick or WASD); the camera follows | Moving, looking | Cold open (`startCold`, solo) |
| 0:20 | A dead knight rises at the road's end, shield up. A single prompt appears: **Attack**. Its first swing has a long, slow tell | Attack; take one hit | Attacking, that foes telegraph | — |
| 0:45 | Second prompt when the knight raises its sword: **Roll**. The roll goes through the swing (slow motion on success, already built) | Roll | Rolling through attacks | Clean-roll slow motion |
| 1:10 | The knight hits harder each time and cannot be killed (it is not meant to be). When the player falls, the knight kneels over them and says one line: *"Not marked. Not ours. Let the forest have it."* | Fall | That this world is older and stronger than them | Cold open loss |
| 1:30 | Dawn at the Hearthfen bedroll. Fists. Tanic is visible at the lane end with a lantern, hold-to-speak prompt only when near. The bell rings once | Walk to Tanic | Interaction | `q_bell` start (`cflag:tanic`) |
| 2:00 | Tanic's first talk: short (three lines). He gives the first objective: "You'll want an edge. Flint by the mill-race, wood anywhere." **[Proposal]** He looks at the player too long, and says nothing about why | Talk | Talk; objectives | Tanic lines |
| 2:30 | Gather flint and wood (two nodes on the path, glowing softly the first time) | Hold to gather | Gathering | Nodes |
| 3:15 | Craft a Stone Knife at hand from the bag (one recipe lights up) | Open bag, craft | Crafting | `recipe_stone_knife` |
| 3:45 | Sera the hunter shouts from the tree line: a wolf is in the sheep pen. The first real fight: one wolf, alone, near the pen | Fight; the pounce tell is long | Light combo; the reward of reading a tell | `q_wolves` reworked (§ quest map) |
| 5:00 | Wolf down. +XP floater, leather drops. Sera: "Clean. Come and find me when you want work." The **first Mark progress** appears in a small corner banner: *Beast-Blooded 1/20* — no explanation yet | Pick up | Loot; that something is counting | Marks |
| 5:30 | Back to Tanic: `q_bell` completes. Reward: 80 XP (**level 2** at 100 needs one more kill), 10 crowns, and a **Bandage ×2 lesson**: Tanic patches the player's arm. The quick-heal button lights up | Talk | Healing | `q_bell` |
| 6:30 | The first "something to discover": a child (Wren) runs past singing the penguin rhyme. A toy soldier lies on the path where she ran; picking it up gives a rumour: *"There's more of them under the mill."* The mill cache (`c_over_mill`) gets a marker on the compass as a rumour, not a waypoint | Follow, explore | Rumours lead to finds | Rumours, finds |
| 8:00 | The mill cache: copper, bandages, crowns, and a **note** that starts the Toy Soldiers side story (quest map §3) | Open | Exploration pays | `c_over_mill` |
| 9:00 | Tanic, unprompted, as the player passes: *"The castle on the hill was a nursery once. If you go, go with a better edge than that."* `q_cookie` is offered. The castle is visible on the horizon, lit from inside | Accept | The next goal is visible and personal | `q_cookie` |
| 10:00 | Level 2. The level-up shows one sentence of what changed (*"+9 health. Your strikes land 3% harder."*) and, the first time, opens the **character card** for five seconds | — | Levelling | Level-up banner |

**What is cut from the current opening:** the stack of tip popups; "make a knife" as a fetch with no context.

**Online first ten minutes:** the cold open plays for each new character online too. It is a personal instance (local, no server state), so it needs no multiplayer handling. Friends meet at the Hearthfen bedroll.

## 4. Stage C — The first hour

Each system appears when it is needed. Each row is a beat; the order is fixed, the timing approximate.

| Time | Beat | New system | Test of the previous system |
| --- | --- | --- | --- |
| 10–15 min | Sera's hunt: two wolves together on the forest edge | Packs, lock-on (prompt appears the first time two foes are near) | Roll |
| 15–20 | Mara the smith: *"Copper in the creek stones. Bring me five and a stick of wood and I'll show you a forge."* The copper nodes need the stone pick from the bench | Bench and forge stations, picks as keys | Gathering |
| 20–25 | Copper Sword forged at Mara's forge (she hammers with the player). The sword is visibly longer; first equipment comparison card | Equipment upgrade | Crafting |
| 25–30 | The goblin camp east of the mill (3 goblins + **the Redcap**, a named elite with a shield-break heavy) | Block and **parry** taught by the Redcap's slow overhead; a prompt appears only on the first block attempt | Lock-on, packs |
| 30–35 | The Redcap drops a **Leather Cap** and its red cap (trophy rack peg). The first armour piece | Armour | Parry |
| 35–45 | Approach to Cookie's Castle: toy soldiers on the road, a giant music box stall | The region mechanic, **Toy Aggro** (§5.1) | Everything |
| 45–55 | Castle interior: the weight puzzle (`slab`), the nursery (`nursery`), the rocking horse | Environmental puzzle, a mini-boss (rocking horse) | Combat in narrow spaces |
| 55–65 | **Cookie** (§7.1) | First boss | Every mechanic so far |
| ~65 | Cookie's Blade, Pick and Core. The Green Gate opens (`gate`). In Hearthfen the children stop singing, then sing a new verse (the bible's consequence). Tanic is waiting at the gate | Boss reward, world change | — |

**Sense of achievement at the end of the session:**

- a boss beaten;
- a gate opened;
- a weapon from the boss;
- level 5 or 6;
- the first Mark rank (Nursery-Wise I or Beast-Blooded I);
- a visible change in the village.

## 5. Acts II–IV, region by region

Each region gets **one signature mechanic** (from the bible where it exists), a small number of **exceptional places** instead of a checklist, and a clear arc. Main quests and NPC arcs are in the quest map; here is the play.

### 5.1 Act I — Hearthfen, the Giant Forest, Cookie's Castle

| Aspect | Design |
| --- | --- |
| Story | The Unmarked arrives. Tanic recognises something. The castle on the hill was a nursery during the March; its idol, Cookie, still "calls the children in" |
| Main objective | `q_bell` → `q_cookie` |
| Signature mechanic | **Toy Aggro** (bible §6.1): while Cookie lives, toys near the castle (dolls, blocks, tin soldiers) wake when the player passes. Burning them (Ember, once learned) or breaking the music box stalls stops them. It teaches reading the world for threats, and it dies with Cookie |
| Foes and roles | Wolves (flankers), goblins (skirmishers), the Redcap (elite), toy soldiers (swarm), mice (nuisance), the rocking horse (mini-boss) |
| Exceptional places (3) | **The mill undercroft**: toy soldier cache, start of the Toy Soldiers story. **The first hearth stone** (`s_over_first`) on a ridge with a view of the castle and, far east, the Kingdom's towers. **The prospector's dig** behind the waterfall (`v_over_quarry`, stone pick) with the copper hoard |
| Rewards | Copper Sword (crafted); Leather pieces; Cookie's Blade (unique, see §6.3), Cookie's Pickaxe (iron), Cookie's Core (gate key) |
| Capability gained | Iron mining (only with Cookie's Pickaxe: the Iron Pick leaves Holt's shop); Ember (Tanic's `ember` flag after the edge check) |
| What opens | The Green Gate → the Kingsroad → Harrenvale |

### 5.2 Act II — Harrenvale, the Hunting Grounds, the Royal Kennels

| Aspect | Design |
| --- | --- |
| Story | A kingdom held together by a ledger. Castellan Voss keeps order with debts and wax seals. Elspeth lost her dog Boe to the kennels' collar. Voss's ledger has a struck-out name: Finlay |
| Main objective | `q_gate` → `q_collar` (Boe), with `q_oath` (Voss's trust) required for the causeway |
| Signature mechanic | **Law** (bible §6.2), scoped small: drawing a weapon in the Harrenvale market makes guards warn, then fine (crowns). Paying Voss's oath (`q_oath`) makes the guards salute. It is a crown sink and makes the town a place |
| Foes and roles | Bandits (mixed skirmishers), deserters (heavy, armoured), hounds and black wolves (flankers), boars (chargers), kennel hounds (pack), the Kennelmaster (elite with a whip that pulls) |
| Exceptional places (3) | **The garrison cellar** (`v_king_cellar`, copper pick): iron hoard and a soldier's letter about Finlay. **The ruined lodge shrine** in Blackwood at dusk, where the first rune stone about Boe stands. **The Kennels' secret nook** (exists in the kennel builder), reached via the cart-and-plates puzzle |
| Crafting | The full Harrenvale stations; steel; the first real choice of weapon family (§6.2) |
| Boss prep | Elspeth gives the **Hound Bell** before the Kennels (the bible's "bell makes phase 1 safer"; the trinket exists as a reward today and moves to before the fight) |
| Rewards | Smacko (unique), Boe's Fang (→ the Fangbreaker), the Red Collar (key; returned to Elspeth for the Hound Bell's upgrade, which calms hounds) |
| What opens | The causeway (with `q_oath`) |

### 5.3 Act III — The Dark Mire, the Black Keep

| Aspect | Design |
| --- | --- |
| Story | Drear rings its bells as the water rises. Mother Phem keeps the drowned from the village. Across the water, the Black Keep: Finlay walked in, in black armour, and never came out. The Keep's guard still holds an oath to a captain who left |
| Main objective | `q_causeway` → `q_keep` (Finlay) |
| Signature mechanic | **Knee-deep water** (bible §6.3): in deep water, movement is 70% (already in code), the roll is shorter, and heavy attacks splash a slow onto nearby foes. Plus **rot** (the one status effect the Mire earns): drowned and witch attacks build rot; full rot halves stamina regen until cured by Rot Tonic or a Drear bell. Rot Tonic finally has a job |
| Foes and roles | Drowned (slow, grabbing), crocs (ambushers in water), witches (ranged support that curses), black guards (shielded line), keep knights (heavy elite), crypt dead (swarm in the crypt) |
| Exceptional places (3) | **Drear's sunken strongroom** (`v_mire_vault`, Fangbreaker). **The bell under the surface** (bible secret): a clean bell that, rung, silences a witch patrol, and is needed for the Witches' story. **The Keep's crypt**, where the old champion's shield lies (the Black Knight's oath story, quest map §3) |
| Rewards | Black iron, the Black Knight set (Finlay), Finlay's Longsword |
| What opens | The broken ring stair down to the Wasteland (`keep_waste`, `finlay` flag) |

### 5.4 Act IV — The Undead Wasteland, the Dead Citadel

| Aspect | Design |
| --- | --- |
| Story | Ash that is not snow. The dead still march to a roll the Grave King keeps. Brother Caldus buries what he can. Finlay's company is on the roll; one of them is the Unmarked's own scratched-out name **[Proposal]** |
| Main objective | `q_wasteland` (Grave King), with `q_last_rites` |
| Signature mechanic | **Naming** (bible §6.4; built for solo in `naming.ts`): carry a name from a grave to the dead who bore it and they lie down. Online version per MP-10d. Each named dead **reduces the Grave King's court** in the final fight (bible §22.5). Plus **dread**: standing in soul-drain fields drains stamina; Last Rites cures it |
| Foes and roles | Skeletons (line infantry), zombies (slow tanks), ghosts (phasing flankers), necromancers (summoners; priority targets), undead knights (shielded heavy), the Standard Bearer (elite that buffs nearby dead), the Grave Confessor (gatekeeper elite, `citadel_gate`) |
| Exceptional places (3) | **The mass grave** with Finlay's discarded captain's seal (bible secret) and the Unmarked's grave **[Proposal]**. **The ossuary** (`v_waste_ossuary`, Soulbreaker), which becomes the entrance to the Ossuary Deep (endgame dungeon, §10). **The Citadel's roll-hall**, where the names of the March are carved; reading it is how the story's last reveal lands |
| Rewards | Grave iron, the Grave King's Blade, the Soulbreaker, the Crown Shard |
| What opens | The epilogue, and the salt road on the horizon (the next region, not built) |

### 5.5 Why the player wants to move on

Every region shows the next one's landmark:

- Hearthfen sees the Kingdom's towers.
- Harrenvale's walls look south over the Mire's bell tower.
- Drear's boardwalks face the Keep.
- The Keep's broken ring looks down on the ash.
- The Citadel's roof shows the salt road and a white glare: the desert, unreached.

That view is the horizon-hunger pillar, and the plan's impostor landmarks (G-14) deliver it.

## 6. Combat redesign

### 6.1 Movement

Superseded by §13.1 (V5), which starts from the values in the code (`content.ts` `SPEEDS`: run 4.2 m/s, sprint 6.4 m/s). V3's "walk 2.2 / run 5.2 / sprint 7.0" did not match the shipped controller and is withdrawn.

### 6.2 Weapon families

Starting data. The families differ in timing, reach, poise damage and special moves. "Light chain" lists the attacks in order; times are wind-up / active / recovery in seconds.

| Family | Identity | Light chain | Heavy | Charged | Running | Stamina | Poise dmg | Special |
| --- | --- | --- | --- | --- | --- | --- | --- | --- |
| **Sword** | Balanced; the parry weapon | slash 0.18/0.12/0.30 · slash 0.16/0.12/0.30 · thrust 0.22/0.10/0.40 | overhead 0.40/0.14/0.55 | rising cut (launches light foes) | lunge | medium | medium | **Riposte** after a parry deals ×2.0 (Finlay's longsword ×2.5) |
| **Dagger** | Fast; crits and backstabs | stab ×4, 0.10/0.08/0.20 | double stab 0.25/0.15/0.40 | none: **quickstep** (a short roll with 0.2 s i-frames) | slide stab | low | low | Backstab ×2.0 (others ×1.25); crit chance +15% |
| **Axe** | Armour breaker; wide swings | wide 0.24/0.16/0.40 · wide 0.22/0.16/0.40 | chop 0.45/0.14/0.60 | spinning cleave (hits all around) | — | medium-high | high | Ignores 40% of shields' frontal guard; chops trees (a gathering bonus) |
| **Mace** | Stagger; guard breaker | bash 0.26/0.12/0.45 · bash 0.26/0.12/0.45 | crush 0.50/0.14/0.70 | **ground slam** (stagger ring 2.5 m) | — | high | very high | Guard break: three blocked hits stagger a shield foe |
| **Spear** | Reach and spacing | thrust 0.20/0.10/0.35 ×3 at 2.7 m | sweep 0.36/0.16/0.55 (keeps foes off) | **brace** (hold: counters the next charge or pounce) | vault thrust | low | low-medium | Hits through the gaps in a shield line; best against chargers |
| **Greatsword** | Commitment; hyper-armour | wide 0.34/0.18/0.55 · wide 0.32/0.18/0.55 | overhead 0.60/0.16/0.80 with **hyper-armour** from 0.30 s | charged sweep | leaping slam | high | very high | Can block without a shield (60% cut, high stamina cost) |
| **Shield** (off-hand) | Defence | — | **bash** (block + attack): interrupts | — | — | — | medium | Raises threat ×3 while blocking (co-op tank) |
| **Ember** (spell) | Fire; the first magic | bolt (exists) | — | charged: **fan** of three | — | mana | low | Burns toys, webs, rot; doubles vs fire-weak |
| Bow (future) | Pulls and weak points | — | — | — | — | — | — | Deferred until after the campaign is complete |

**Progression per family.** Every family gets a weapon at every tier from iron upward (missing ones added: steel mace, steel spear, steel axe, black-iron dagger, black-iron spear, grave-iron mace, grave-iron spear, grave-iron dagger), so choosing a family is a lasting choice. The boss uniques sit across families (§6.3).

### 6.3 Unique weapons that stay relevant

| Unique | Family | Today | Target |
| --- | --- | --- | --- |
| Cookie's Blade | Sword | 22 dmg, outclassed at once | **Wind-up**: every fourth hit releases a toy-spark that confuses the target (bible "confuse proc"); can be **reforged** at each later tier with that tier's metal (iron → steel → black iron → grave iron), keeping its effect |
| Smacko | Sword (light) | 28 dmg, every fourth hit doubled | Keep; charged attack knocks back (bible). Reforgeable |
| Finlay's Longsword | Greatsword at sword speed | 40 | Riposte ×2.5; **parry window +40 ms while held**. Reforgeable to grave iron |
| Grave King's Blade | Greatsword | 52 | **Roll-call**: kills of the dead lay them to rest (no rising); hits on the undead build a "named" mark that adds damage. Its real use is the endgame (§10) |

**Reforging** (blacksmith): unique + tier metal → same unique, damage raised to that tier's best, effect kept. This turns early uniques into lifelong companions, gives late materials a job, and fixes the "obsolete on arrival" problem. Old saves keep their uniques; reforging is an option, not a migration.

### 6.4 Combat mechanics (definitions)

| Mechanic | Rule |
| --- | --- |
| Hit timing | Damage is applied only during the clip's **active window** (markers, N-02), by a **swept capsule** along the weapon's path between frames (CB-01). One hit per swing per target. A swing that visually misses does not hit. This is the acceptance test (MPT and E2E specs) |
| Stamina | All attacks, rolls, blocks and sprints cost stamina. Regeneration pauses 0.6 s after any cost. At zero: no rolls, slower attacks, and a guard break on the next blocked hit |
| Guard | Blocking reduces damage by the shield's guard (shield 70%, greatsword 60%, others 40%) and costs stamina. A guard break staggers the player for 0.9 s |
| Parry | Block pressed within 0.22 s before impact (+ Still Hand) on a parryable attack: no damage, the foe is staggered (1.3 s) and opens a **riposte** window of 0.8 s. Unparryable attacks have a red tell and a distinct sound |
| Poise | Foes and the player have poise. Hits remove it by the weapon's poise damage. At zero: **stagger** (1.2 s, the "Reeling" bonus). Poise refills after 3 s without hits. Bosses: see the MP design §4.5 |
| Critical hits | Crit chance (5% base, more with daggers) deals ×1.75 **and** large poise damage (bible: crit is a posture hit) |
| Back attacks | Hitting an unaware or turned foe from behind: ×1.25 (×2.0 dagger) |
| Finishers | A staggered or downed humanoid foe below 30% HP can be finished with interact: a short paired animation, invulnerable, kills (normal foes) or deals 15% max HP (elites; not bosses) |
| Hit reactions | Foes: light flinch (no interrupt), heavy stagger (interrupts), knockdown (mace slams, greatsword charged). Player: flinch on light hits only while not attacking; heavy hits stagger |
| Boss vulnerability | Each boss has designed windows (§7) where its guard is open: after its signature attack, after a parried combo, after a mechanic is solved |

### 6.5 Feedback

Hit-stop by weapon (dagger 40 ms, sword 55, axe/mace 75, greatsword 95; crit +25). Camera shake scaled by the same, capped for motion-sensitive settings. Surface impacts with their own particle and sound (flesh, bone, wood, metal, cloth, toy, water). Armour hits spark and ring; the shield clang differs from a parry's bright chime. Death animations are directional where clips exist. Haptics on Android and gamepads (iOS Safari does not support vibration).

### 6.6 Combat that rewards learning

1. **The bestiary teaches.** At "Studied" (10 kills) the page shows the foe's tells; at "Mastered" (50) every blow with its warning time (already built). Add: at "Mastered", **the foe's tell sound plays slightly earlier for you** (+60 ms). Mastery is felt, not only read.
2. **Foes adapt within a fight, not across fights.** A pack that loses its first wolf switches to flanking; a bandit who has been parried twice stops using that attack. Fair and readable.
3. **Mix-ups by family.** Each foe family has 3–4 attacks with at least one delayed variant, so the tenth wolf can catch a player who rolls on rhythm (EN-03).
4. **Mark-driven style.** Weapon-family Marks (R-02) unlock one move per family: sword riposte combo, mace slam chain, spear vault, axe whirl, dagger feint, greatsword charge-through. Playing one way grows that way.

## 6A. Enemy catalogue

Every existing kind is kept. Roles are assigned so that each region mixes at least three roles. "New" marks behaviour to add; everything else exists in `mobs.ts`.

| Family (kinds) | Role | Movement and detection | Attacks (existing) | Weakness / defence | Group behaviour | How the player learns it | Regions |
| --- | --- | --- | --- | --- | --- | --- | --- |
| Wolves, black wolves | Flankers | Strafe (`strafe`), sight 13–15 m; **new**: hear sprinting at 20 m | Pounce (long tell), bite | Fire ×1.2; low poise | Circle; one commits while others flank (new tokens, I-02) | Roll the pounce sideways; lock and punish the landing | Forest, Hunt |
| Hounds, kennel hounds | Pack chasers | Fast; give up at the leash | Bite, lunge | Calmed by the Hound Bell trinket | Charge the weakest player (co-op) | Spear brace counters lunges | Kingdom, Kennels |
| Boars, crocs | Chargers / ambushers | Charge in a line; crocs hide submerged (**new**: surface tell bubbles) | Charge, gore; croc lunge | High mass; vulnerable side-on | Alone or pairs | Sidestep then hit the flank; spear brace | Kingdom, Hunt, Mire |
| Goblins, bandits | Skirmishers | Mixed attacks (`mix`) | Stab, flurry; bandits feint (new) | Low poise | Surround; retreat when hurt (exists) | Lock and space; punish the flurry | Forest, Kingdom |
| Redcap, deserters | Heavy elites | Slow; hyper-armour on attack | Slam (ground), sweep | Parry the overhead; staggered by mace | Lead a pack (new: others wait while it attacks) | The Redcap is the parry teacher | Forest, Kingdom |
| Black guards, undead knights | Shield line | `guard` + `front` (frontal block) | Shield bash, thrust | Back attacks, axe and mace, spear through gaps | Form a line of 2–3 (new) | Flank or break the guard | Keep, Citadel |
| Keep knights, Kennelmaster, Standard Bearer | Elites | Hyper-armour, reel | Heavy combos; the Kennelmaster's whip pulls (new); the Bearer **buffs** dead within 10 m | Mace stagger; kill order | Command packs | Elite fights are short puzzles | Kennels, Keep, Waste |
| Drowned, zombies | Slow tanks / grabbers | Slow, unarmed; **new**: grab (mash to escape) | Grab, slam | Fire ×1.6 (zombies); rot on hit (drowned) | Shamble in groups from water or graves | Keep moving; burn them | Mire, Waste |
| Witches, necromancers | Ranged support | Keep distance (`keep`); **new**: necromancers raise 2 skeletons | Hex, soulfire (ground targets with long tells) | Low HP; close the gap | Stand behind lines; priority targets | Roll through ground circles; kill the caster first | Mire, Waste |
| Ghosts | Phasing flankers | **New**: invulnerable while faded; solid while attacking | Wail, touch | Hit them on their attack | Appear behind the player | Wait for them to solidify | Waste, Citadel |
| Skeletons, crypt dead | Line infantry | — | Slice, chop, stab | Bone: mace ×1.3 | Advance in step (new) | Spacing; mace | Keep crypt, Waste, Citadel |
| Toys, mice, rocking horse | Swarm and puzzle | Toy Aggro (new) | Nips, charge | Fire, music box off | Many weak | Burn or avoid; turn off the source | Castle, Forest |
| Grave Confessor | Gatekeeper elite | Chants (new: while chanting, nearby dead regenerate) | Soulfire volleys, absolution | Interrupt the chant with a heavy or Ember | Protected by a line | Break the chant | Waste |

**AI additions, each tied to a better encounter:**

- **Perception.** Sight cone plus hearing for sprints and combat. Lets the player approach a camp carefully and choose the first target.
- **Search.** A foe that loses the player goes to the last seen point for 6 s, then returns. Makes breaking line of sight a tactic.
- **Attack tokens** (I-02). At most two foes commit at once. Fair in packs.
- **Retreat.** Exists for cowards; extend to casters, who retreat behind the line. Creates priority choices.
- **Night variants.** Wolves hunt in larger packs after dusk; the dead are stronger at night in the Wasteland. Gives the day/night cycle a stake.
- **Navmesh** (I-01) in interiors and towns only. Stops foes stacking on corners.
- **Not added:** cover-taking and complex squad tactics. They add cost without a better encounter in this game's arenas.

## 7. Boss design sheets

Every boss keeps its shipped identity and phases. The sheets add telegraphs, counters, mechanics, solo and co-op versions, presentation and consequences. Co-op mechanics follow MP design §4.4; the party scaling numbers are MP data.

### 7.1 Cookie — "It bows. Then the toys stand up."

| Aspect | Design |
| --- | --- |
| Arena | The nursery courtyard: oversized blocks as pillars, the broken music box in the centre, three toy-box doors. **Change**: the blocks are breakable cover (two hits) so phase 3's beam has counterplay |
| Introduction | The shot system (C-01): music box plays; camera finds Cookie bowing; name card; the toys stand up on the downbeat |
| Personality | Delighted host. Every attack is a "game" |
| Phase 1 — *Waddle* (100–70%) | Peck (short tell), slide (belly-slide line, long tell, unparryable), **call** (two wind-up soldiers). Vulnerable: after the slide, dizzy 1.5 s |
| Phase 2 — *Coat open* (70–35%) | Armature out. **Bow → spin** (the bow is the tell, 0.8 s), **eye-beam** sweep (tell: eyes brighten, beam follows the target for 1.2 s; blocks break it), slam (long tell). Vulnerable: after the spin, dizzy |
| Phase 3 — *Perched* (35–0%) | Climbs the music box (exists). Arena toys become hazards on the beat of the music. Calls soldiers every 15 s. **Back-stitch**: a heavy from behind while he is perched staggers him off (bible). Burning the box's cloth with Ember drops him early |
| Telegraph rule | Every attack has a body tell and a music-box note (each attack its own note) |
| Solo | As above. Party size 1 multipliers |
| Co-op | Wind-up keys (MP design): two keys on opposite walls shield the perch until both are wound within 2 s. Toy chorus at n ≥ 3: soldiers from the doors; one player holds a door |
| Effects and sound | Sawdust and wind-up sparks; lullaby → broken clock march (exists); the beam hums |
| Reward presentation | Cookie unwinds and stops; the music box plays one last bar; reward card with Blade, Pick and Core; the Core floats to the player |
| World change | Toys in the forest go still. Children's rhyme changes. Green Gate opens. Tanic waits at the gate with a line about the March **[Proposal: his first reveal]** |

### 7.2 Boe — "He wags. The collar glows."

| Aspect | Design |
| --- | --- |
| Arena | Boe's den in the Kennels: roots, a thrown stick that becomes a hazard (bible), the kennel bell on a post |
| Introduction | Boe trots up wagging. **Choice**: if the player sheathes (holds block without a weapon drawn), he licks (a small heal) and the collar glows anyway. If they strike first, the collar glows at once |
| Personality | A good dog. The collar is the villain |
| Phase 1 — *Play* | Charge (lateral dodge), nip, **fetch**: throws the stick, which bounces as a hazard; **lick** interrupts casting. With the Hound Bell trinket, phase 1 lasts 20% longer and the charge tell is longer (bible) |
| Phase 2 — *The collar* | Knockback pounce, **collar pulse** (expanding ring; roll through it), the collar glows brighter as he takes damage |
| Phase 3 — *Ear-wings* | Short flights, **dive** (shadow tell on the ground), lands dizzy. Attack only on landing (bible) |
| Counter | Striking the **collar** (a weak point on his neck, only exposed after a pulse) deals ×1.5 and shortens the phase |
| Solo | As above |
| Co-op | Bell tether at n ≥ 2: Boe chains the top-threat player to the kennel bell post; others strike the post to free them. Kennel pack at n ≥ 3 |
| Effects and sound | Warm folk theme; percussion on the collar bell (exists); the pulse rings the bell |
| Reward presentation | The collar breaks; Boe sleeps (he is not killed on screen) **[Proposal]**. Reward card. Elspeth arrives in the den |
| World change | Elspeth's lines change (exist). The dogs of the north go quiet (exists). Returning the Red Collar to Elspeth upgrades the Hound Bell to calm all hounds |

### 7.3 Finlay — "He is already here. He is furious you are late."

| Aspect | Design |
| --- | --- |
| Arena | The broken ring at the top of the Keep, in black rain. **Change**: the ring loses floor segments between phases (bible's Finster arena), so the rite's circles have to be read against the edges |
| Introduction | The castle is quiet. He stands with his sword down. One line, then the guard drops |
| Personality | Furious duty. He fights properly |
| Phase 1 — *The captain* | Guard and **riposte**: he parries the player's predictable third light hit (exists). Teaches: vary the chain, use heavies |
| Phase 2 — *Helm off* | Faster combos, **lunge** across the ring, **leap** slam |
| Phase 3 — *The rite* | "Smell my fingers." A circle under each player; leave it within 5 s (exists). Then a last stand: combos chain into a rite every 45 s |
| Vulnerability | After a successful rite dodge he is open for 1.5 s; after a parried lunge he staggers |
| Solo | As above |
| Co-op | Sworn circle at n ≥ 2 (two circles merge if players leave in the same direction). Oath duel at n ≥ 3 |
| Effects and sound | March theme; almost silence in the rite (exists); the soured ground |
| Reward presentation | He kneels. He does not die **[Proposal, see K1 and §9]**: he says the bible's line about the Tear and walks off the broken edge into the black rain. The Black Knight set and his Longsword are left on the ring |
| World change | The Keep's guard stands down; Voss strikes Finlay's name from the ledger (exists). The stair to the Wasteland opens |

### 7.4 The Grave King — "The court kneels. The femurs creak. He stands." (rebuild)

The current implementation reuses Finlay's duel. The rebuild follows the bible (§22.5: court of bones, personal duel, mass call; naming reduces adds). It needs a new boss module (`play/bosses/graveking.ts` proper) and a new arena layout in `citadel.ts`.

| Aspect | Design |
| --- | --- |
| Arena | The Throne of Femurs: a round court with **six court niches** (skeleton courtiers), two ghost braziers, the throne on a raised dais. A spectral court circles above (visual) |
| Introduction | Bible §22.5: "Names. If the player has marked graves, he hesitates one beat." Default: the roll is a bell rhythm, and a 1 s hesitation if any grave is laid. Reading names aloud is a proposal (D18) |
| Personality | Cold authority. He does not hate the player; he is taking attendance |
| Phase 1 — *Court of bones* (100–65%) | He stays on the throne. **Roll-call**: every 12 s he names a courtier, who rises from a niche and attacks (one per named-dead missing). Courtiers fallen in this phase rise again unless the player stands on their niche for 2 s (co-op version promotes this). The King casts **sentence**: a slow line of grave-fire toward the player. To bring him down: break two **braziers** (heavy or Ember), which forces him off the throne |
| Phase 2 — *The personal duel* (65–30%) | He fights with the Grave Blade: slow, enormous sweeps, a **kneel** (forces everyone in front to kneel for 1 s unless they roll at the bell sound), and a **sceptre throw** that returns. Different from Finlay: big, slow, area-denial rather than fencing |
| Phase 3 — *Mass call* (30–0%) | He calls every remaining courtier at once, then retreats to the dais behind a bone ward. The ward falls when the courtiers fall. **[Proposal, D18]** speaking a carried name at the dais breaks it instantly (BS-06, flag off by default). The approved naming pay-off is the smaller roll-call (§13.6) |
| Telegraphs | **Default (V5): non-verbal** — bell tolls, poses and choir notes (§13.6). Spoken roll words are an unapproved proposal (D18) behind `veyrmarch.ff.gk_lore` |
| Solo | Courtier count 2–4 depending on naming; braziers broken one at a time |
| Co-op | MP design: court of bones (stand on graves), crown of femurs (both braziers within 4 s) at n ≥ 3; the dais ward needs two names at n = 4 |
| Effects and sound | Few-voices choir and drum (bible); the roll as a spoken rhythm |
| Reward presentation | He finishes the roll with the player's name, and stops, because that name is not on it **[Proposal]**. The crown cracks; the Crown Shard points south-west. Reward card: Grave King's Blade, Soulbreaker, Crown Shard |
| World change | The dead stop marching. Wasteland foes thin to half; the ghosts are gone. Caldus's camp becomes a chapel with a shop (crown sink). The epilogue begins |

## 8. Stage F–G — Late campaign and ending

**Late game (Acts III–IV) must demand mastery.**

- Finlay punishes button-mashing (riposte).
- The Wasteland mixes shield lines, casters and phasing ghosts, so the player has to read a group and choose targets.
- The Grave King tests everything: adds, a duel, and a mechanic that rewards exploration (names).
- **Equipment feels earned:** the Black Knight set is the late set because it now carries the best set bonus. Grave iron gives raw defence; the choice between them is a build decision. Reforged uniques make the player's long-time weapon their best one.

**The ending (`q_epilogue`, new).** It uses established canon only. The extra beats are proposals.

1. **The Citadel.** After the King falls, the roll-hall's names fade, all except one carved line the player could not read before: a scratched-out name (the Unmarked's) **[Proposal]**.
2. **Return to Hearthfen** (fast travel offered). The village changes, built from the world flags:
   - the bell is rung for the player;
   - children sing a verse about the Grave King;
   - Elspeth (if Boe is beaten) has Boe asleep by her door **[Proposal]**;
   - Voss's ledger page is pinned at the shrine;
   - Caldus's priests visit;
   - Mara has forged a plaque for the trophy rack.
3. **Tanic.** At night by the workshop fire he tells the first part of his secret (bible §18.4: he was a March-Warden's adjutant; he knew Finlay as a captain; he failed to hold a seal). He gives the player the March-Warden's whistle **[Proposal: a trinket that opens the Wardens' Rest, §10]** and asks them to follow the Crown Shard.
4. **The Salt Road view.** From the hill above the castle, the shard glows; far south-west a white glare. Credits roll over the village, then return the player to free play with the title card *The sealed lands, Chapter One — complete. The salt road waits.*
5. **The record.** The character card shows campaign time, deaths, Marks, the first and last boss, and the earned title.

This pays off what the game has set up: the Wardens, Finlay, the Unmarked, and Tanic. It keeps Finster/Finlay and the Tear for the future final chapter, as the bible intends. It shows the world changing and returns the player to a world worth staying in.

## 9. Canon proposals (owner approval needed)

| ID | Proposal | Rationale | Risk if rejected |
| --- | --- | --- | --- |
| P1 | **Finlay is Finster** (his given name; "Finster" is what the ledger and the dead call him). At the Keep he is beaten, kneels, and walks into the Tear rather than dying. The final audience with him remains the bible's ending, for a later chapter | Reconciles the shipped boss with the bible's final boss without renaming anything | If Finlay is a different person, the bible's Finster needs a new final-boss look; the Keep fight stays as is |
| P2 | The **Unmarked's name** is on the Grave King's roll, scratched out (the bible already has "a grave with the player's unset name scratched out" in the forest). The Grave King cannot finish the roll with it | Gives the player a personal stake in Act IV and sets up the next chapter's question: who sealed the Unmarked out? | Use the forest grave secret only |
| P3 | Boe **sleeps**, not dies, when the collar breaks, and returns to Elspeth | Tone ("a good dog"); Elspeth's existing lines already grieve, which would need small changes | Keep current outcome |
| P4 | Tanic's first reveal at Cookie's defeat; second at the epilogue | Bible lists five reveals; two fit the shipped acts | Defer Tanic's arc |
| P5 | The **Wardens' Rest**: an endgame dungeon behind the ossuary (§10) | Uses existing assets and the Soulbreaker's purpose | Endgame without a new space |


## 9A. Approval status of story content (V5)

**The rule.** Devin ships only **approved** or **shipped** story content by default.

- *Approved* means it is in `Docs/design/MASTER_GAME_DESIGN_BIBLE.md`.
- *Shipped* means it is player-visible text in the game at `eb6ca56`.

Anything else is a **proposal**. A proposal is built behind `veyrmarch.ff.lore_<id>` (default off), with a default that uses approved or shipped material, so no mechanic or quest depends on it. Approval is recorded in `DECISIONS.md` (P0-02) under D15–D18.

| Element | Where | Status | Default without approval |
| --- | --- | --- | --- |
| Grave King takes roll; hesitates if graves are marked; court of bones, duel, mass call; naming reduces adds | Bible §22.5, §6.4 | **Approved** | — |
| Naming the dead (six graves, their inscriptions) | `data/naming.ts` | **Shipped** (solo) | — |
| Grave King spoken attack words, the "last roll", dais naming, the roll stopping at the player's name | §7.4, §13.6 | Proposal (D18, P2) | Non-verbal tells; the ward drops when the courtiers fall; the crown cracks |
| Finlay = Finster | §9 P1 | Proposal (D15) | Shipped kneel ending; the name "Finlay" only |
| "Smell my fingers." (the rite) | `bosses/finlay.ts` | **Shipped** | — |
| Boe sleeps rather than dies | §9 P3 | Proposal (D18) | Shipped outcome |
| Tanic's first reveal at Cookie | §9 P4 | Proposal (D18) | Bible reveal 1 only: "one line too precise about the castle" |
| Tanic "admits he served the March" | Bible §18.4, reveal 3 ("Wasteland seal") | **Approved** | — |
| Tanic "knew Finster as a captain" | Bible §18.4 | Approved, but it names Finster | Before D15 is decided, he says "a captain", without a name |
| Epilogue: bell rung, Caldus's camp becomes a chapel, Crown Shard points south-west, salt road | Bible §6.4 ("Priests will camp", Crown Shard reward, salt-road unlock) | **Approved** | — |
| Epilogue: children's verse; Voss's ledger page at the shrine; Mara's plaque; scratched-out name in the Citadel | §8 | Proposal (D17/D18) | The bell, the priests and the shard view only |
| Wardens' Rest dungeon | §9 P5 | Proposal (D18) | The Ossuary Deep uses existing spaces |
| Ending title card "The sealed lands, Chapter One — complete. The salt road waits." | §8 | Proposal (D17) | CP-02's interim card: "The Grave King has fallen. The salt road waits." (uses approved bible facts only) |

**Test.** E2E RT-10 (E2E spec §8) runs the campaign with every `lore_*` flag off and asserts two things:

- No string from the proposal list appears in the UI.
- Every quest and boss completes.

## 10. Stage H — Endgame

**Principle.** Every activity is content: a fight, a place, a story, or a mastery goal. Nothing is gated by time. Rewards are cosmetic, Marks, reforging, or horizontal (new ways to play), never mandatory power.

| Activity | What it is | Built on | Reward |
| --- | --- | --- | --- |
| **Warden Rematches** | Each boss at the shrine, harder: new attack variants, no healing items, optional modifiers | Rematches (exist, solo) → server version (MP-44) | Gilded trophies, cosmetic set variants ("Gilded Cookie Blade" skin) |
| **Hunts** (replace bounties) | Nine named elites, one per zone, with a story line and a lair: *the Grey Matron* (a wolf mother in the Forest), *Tax Knight Orren* (Kingdom), *the Kennel Widow*, *the Bell Witch* (Mire, bible), *the Twice-Oathed* (Keep), *the Last Drummer* (Waste, ties to Tam Greel's grave), and three more | Mobs + elite data | Hunt trophies; a unique cosmetic per hunt; Mark progress |
| **The Ossuary Deep** **[P5]** | A five-floor dungeon behind `v_waste_ossuary`, floors drawn from the shipped interiors' kits, ending at the Wardens' Rest: echoes of all four bosses in sequence (bible's "memory beasts" idea) | Interiors kit, boss echoes (reduced movesets) | Grave-iron reforging materials; the Warden's cloak cosmetics |
| **Mark mastery** | Rank III of every Mark; a fourth "Sworn" rank for one Mark of the player's choice, which changes a move (not a number) | Marks | Title; move change |
| **Weapon mastery** | Per-family mastery from use; at mastery, the family's Mark move upgrades | R-02 | Moves |
| **Exploration completion** | All places, stones, graves; the Places journal fills a painted map | Finds, rumours | Map art; cartographer's title |
| **The Unshriven** | An optional hard mode for a new character: no map markers, foes at night variants always, one wake per zone | GAME_DIRECTION idea 25 | Title and a cosmetic |
| **New Game Plus** | Keep Marks and uniques; foes remixed with elite variants; bosses with their co-op mechanics active solo at reduced scale | Encounter system | Reforging to a "+" tier |
| **Co-op Twin Wardens** | MP design §10 | Encounter system | Co-op trophy |

**Levels 21–25.** Re-pace the XP curve (quest map §5) so the main path ends at **level 20**, and levels 21–25 come from endgame content: Hunts, Rematches and the Ossuary. They are never required for the campaign.

## 11. UI that supports the play

The full screen list is in the AAA plan §7. Gameplay-specific needs:

- **Objective line** shows *why* in five words where possible ("Speak to Tanic — he knows the castle"), plus distance and a soft compass marker. Rumours appear as hollow markers.
- **Quest tracker:** main quest plus one pinned side story; never more than two lines in combat.
- **Map:** painted region map with discovered places; fog of discovery; rumour pins.
- **Combat readability:** the unparryable tell is red with a sound. The poise bar appears under the target's health bar only while locked.
- **Boss bar:** name, phase pips, the co-op revive pool and the current mechanic ("Wind the keys 0/2").
- **Weapon switching:** two quick slots (main + alternate family) on the HUD; swap is a 0.3 s action.
- **Equipment comparison:** green and red deltas; family move preview (a short looping clip).
- **Crafting:** missing materials link to where they are found ("Black iron — the Keep, the Mire vault").
- **Statistics:** the character card (exists) plus damage, defence, poise, and equip load.
- **Party:** party frame with health, downed state, revive progress, Marks.
- **Downed and revive:** a ring and timer on the downed player; a progress ring on the rescuer.
- **Rewards:** reward card (exists) with the item's family move shown.
- **Accessibility:** subtitles for every boss line; reduced motion; colour-blind-safe tells (shape and sound, never colour alone); text size; hold-to-toggle.
- **Platforms:** every element verified at 390x844, 844x390, 1280x720 and with a gamepad.

## 12. Technical feasibility and save safety

| Change | Fits the architecture? | Notes |
| --- | --- | --- |
| Opening, cold open, menu changes | Yes | `App.tsx`, `Online.tsx`, cold open exists |
| Combat (swept hits, movesets, poise, equip load) | Yes, after T-02 (combat extraction) | Client-side combat; server prices boss hits only. `vm_boss_hit` must learn the new family timings (MP-07) |
| Region mechanics (Toy Aggro, Law, water/rot, naming, dread) | Yes | Zone builders + mobs; Law needs a `crimes` counter on the member; rot and dread are client status effects |
| Grave King rebuild | Yes | New boss module; `vm_bosses` row unchanged except `party` config |
| New quests and the epilogue | Yes | Quest data + `vm_quests` seed; `gen-seed.mjs` keeps client and server in step |
| Reforging | Yes | New recipes that take a unique as input and output the same id with a `tier` field on the item instance (new column `vm_items.tier`, default null = original). Old items unchanged |
| New weapons per family | Yes | Items + recipes + seed |
| Iron Pick removed from shop | Yes | Shop stock; owned picks stay |
| XP curve change | Yes, with care | The level is derived from XP. **Never lower anyone's level:** the new curve may only make levels cheaper, or the server keeps `max(old level, new level)` stored per character (migration test) |
| Talents → Disciplines | Yes (D1) | Spent points kept; nodes gated going forward |
| Endgame dungeon | Yes | A new zone id `ossuary` with portal flag `grave_king`; reuses interior builders |
| Online parity | MP workstream | Naming, finds, mining, rematches online (MP-10d, MP-41..44) |

Every save-touching change ships with a fixture test over the v1, current and live-schema fixtures (P0-11, MP-10b), in solo PGlite and in realm SQL.

## 13. Implementation specification (V5, authoritative)

**Status.** V5, 29 November 2026, written against `eb6ca56`. It replaces the V4 §13. Every "current" value below was read from the code at that commit, with the file named. Every "target" is a starting value that the named test validates. Nothing here is implemented yet.

**One source of truth per number.**

| Kind of value | Lives in |
| --- | --- |
| Controller speeds | `web/src/game/content.ts` (`SPEEDS`) |
| Action timings | `web/public/models/*.clips.json`, once N-02 lands; until then `Game.ts` `startAction` |
| Boss attack numbers | `web/src/game/data/bossTables.ts`, once BS-00 lands |
| Foe attack numbers | `play/mobs.ts` `MOBS[...].attacks` |

Documents quote these files; they never define a second copy.

### 13.1 Movement (authoritative values)

| Quantity | Current (code) | V5 target | Source / task | Test |
| --- | --- | --- | --- | --- |
| Run (full stick, any movement key) | **4.2 m/s**. The constant is misleadingly named `SPEEDS.walk` | 4.2 m/s, unchanged. Rename the constant to `SPEEDS.run`, keeping `walk` as a deprecated alias until GX-01 merges | `content.ts`, GX-01 | Unit: `speedFor(1) = 4.2` |
| Analog response | `4.2 × min(1, stick × 1.25)` after the 0.12 touch / 0.18 pad dead zone, so the stick reaches full speed at 0.8 | Stick 0.12–0.50 gives a **walk of 1.6 m/s**; 0.50–0.80 ramps linearly 1.6 → 4.2; ≥ 0.80 gives 4.2 | GX-01 | Unit: the speed curve at 0.3, 0.5, 0.65 and 0.9 |
| Walk (keyboard) | None | **C toggles walk** (1.6 m/s) | GX-01, IN-01 | Unit |
| Sprint | **6.4 m/s**. Triggered by stick > 0.92 when not locked on, or by Shift. Drains stamina at 11/s only in combat; blocked while blocking or during an action | Unchanged | `Game.ts` ≈ line 3294 | — |
| Speed cap | `SPEEDS.cap = 7` is **defined but never read** (`grep` finds no use) | Delete the constant in GX-01. No 7 m/s cap exists in behaviour, and documents must not quote one | GX-01 | `tsc` |
| Movement while acting | Blocking caps speed at 2.0 m/s. Charging ×0.35. Attacking ×0.35, movable only after 70% of the action. Casting ×0.3. Water ×0.7 | Unchanged | `Game.ts` ≈ lines 3236–3302 | — |
| Acceleration | Rate 10/s (95% in 0.30 s); stopping 14/s (95% in 0.21 s) | Rate 12/s (0.25 s) and stopping 20/s (0.15 s) | GX-01 | Harness: time to 95% speed and stop distance |
| Turning | 12 rad/s; strafes to face the target when locked on | 12 rad/s moving; **6 rad/s during an attack's wind-up**; **0 during active frames** | GX-01, CB-02 | Unit |
| Roll | 0.46 s; peak 9 m/s decaying to 4.05 m/s, about **3.0 m**; i-frames for the first **0.32 s**; costs **20 stamina** × talent `rollCost` × (1 − Mark), needs ≥ 12. (V4 said "9 stamina": that 9 is the unused `hitAt` argument of `startAction("dodge", 0.46, 9)`) | Light load unchanged. Medium load: 0.52 s, 0.30 s i-frames. Heavy load: 0.58 s, 0.28 s i-frames (CB-12) | `Game.ts` ≈ line 3940 | Unit per load |
| Stamina | Regenerates 32/s (10 while blocking) after a pause: 0.4 s sprint, 0.6 s roll, 0.7 s attack | One pause of 0.6 s after any spend | GX-01 | Unit |
| Server movement check | `vm_heartbeat` rejects moves faster than 9.5 m/s × Δt + 8 m (`schema.sql` ≈ line 760) | Unchanged. **Rule:** no V5 change may produce a sustained speed above 9.5 m/s, including knockback (`kx`/`kz`) and lunges (1.5 light, 2.4 heavy impulse) | MP-T3 adds a test | RPC test: a 9 m/s roll for 0.46 s is accepted |
| Camera | Boom 5.8 m outdoors, 5.4 indoors, 7.2 portrait, 7.4 boss; 0.3 m collision steps; pad yaw 2.6 rad/s, pitch 1.5 rad/s, pitch clamp −0.15 to 1.05 | Unchanged, except that the locked-on framing keeps both actors in view (up to +1.5 m height and distance for large foes) | `Game.ts` ≈ lines 2955–2996 | Screenshot of each boss while locked on |
| Lock-on | 16 m range, 1.3 rad cone | Unchanged, plus target switching (§13.2) | CB-06 | CL-06 |
| Ledges | No jump | Context vault or drop at authored ledges only (D19) | GX-01b | Harness at each ledge |

**Animation agrees with movement.** This replaces the graphics spec V4 "walk 2.2 / run 5.2 / sprint 7.0".

- The locomotion blend's input is the **actual** `P.speed`.
- Each clip's natural speed is **measured** by N-01 and stored as `speed` in `clips.json`:
  1. Measure the foot-bone stride per cycle.
  2. Multiply it by the cycle rate.
- The blend nodes sit at the controller speeds above: idle < 0.3, walk 1.6, run 4.2, sprint 6.4 m/s.
- When a clip's natural speed differs from its node speed, the **playback rate** is scaled (`rate = nodeSpeed / clip.speed`, clamped to 0.8–1.25). The controller is never changed to suit a clip.
- Outside that clamp, the clip is flagged for replacement (A-01 clip list).
- Today `poseAdventurer` gets `move = speed / 4.2 × (sprint ? 1.45 : 1)` (`Game.ts` ≈ line 3373). N-01 replaces that formula.
- **Foot-slide acceptance** (N-01): < 5 cm per stride at all four nodes, measured from bone positions in the harness.

### 13.2 Controls and input map (authoritative)

**What the code does today.** It was read from `Game.ts` `onKeyDown` (≈ line 3848), `PAD_DOWN` (≈ line 4660) and `ui/Controls.tsx`.

| Input | Action today |
| --- | --- |
| WASD / arrows | Move |
| Shift | Sprint |
| J (hold to charge) | Attack |
| K / Space | Dodge |
| E | Interact |
| F (hold) | Block |
| Q | Ember |
| I / Tab | Bag |
| H | Heal |
| T / R | Lock |
| Esc | Pause |
| Mouse (any button held, drag) | Look |
| Mouse click (< 6 px of travel) | Light attack |
| Mouse heavy attack | **No binding** |

Gamepad, by standard-mapping button index:

| Button | Action today |
| --- | --- |
| A (0) | Dodge (confirm in menus) |
| B (1) | Dodge in play (back in menus) |
| X (2) | Attack |
| Y (3) | Interact |
| LB (4) | Block |
| RB (5), RT (7) | Attack |
| LT (6) | Ember |
| Select (8) | Bag |
| Start (9) | Pause |
| R3 (11) | Lock |
| D-pad up (12) | Heal |

On touch, the left 46% of the screen is a floating stick (dead zone 0.12) and the right side is look. The buttons are attack (hold to charge), dodge, block, Ember, lock, bandage and the context prompt.

**Problems.**

1. The V4 table bound Q to both block and switch-target, and E to both interact and switch-target.
2. It bound J to Journal while J is attack.
3. It claimed LMB/RMB attacks that do not exist.
4. It claimed a touch dead zone of 0.08 (the code uses 0.12).
5. Today's pad has **three** attack buttons and **two** dodge buttons, and no way to heavy-attack except holding.
6. There is no weapon-swap or target-switch binding anywhere.

**V5 default map.** One primary binding per action per device, with an optional secondary that is the same action (a legacy alias). Contexts are play, menu, dialogue and map; a key may mean different things in different contexts.

| Action | Keyboard + mouse (primary / secondary) | Gamepad (standard mapping) | Touch |
| --- | --- | --- | --- |
| Move | WASD / arrows | Left stick | Floating stick, left 46%, dead zone 0.12 |
| Walk toggle | C | L3 click | Stick 0.12–0.50 (analog) |
| Sprint | Shift (hold) | Left stick > 0.92 when not locked, or L3 hold while locked | Stick > 0.92 |
| Camera | Mouse with **pointer lock** (click the canvas to capture; Esc releases). Fallback without pointer lock: drag with the **middle** button | Right stick | Drag on the right side |
| Light attack | LMB click / J tap | RB | Attack button, tap |
| Heavy (charge) | LMB hold ≥ 0.25 s / J hold | **RT** (hold to charge) | Attack button, hold |
| Block (hold), parry (tap in time) | **RMB** / F | LB | Shield button |
| Roll | Space / K | **B** | Roll button |
| Interact | E | **A** | Context button |
| Ember | Q | LT | Ember button |
| Quick heal (bandage) | H / 1 | D-pad up | Bandage button |
| Quick item slots 2 and 3 | 2, 3 | D-pad left / right cycles; D-pad up uses | Quick bar (U-22) |
| Weapon swap | R | X | Weapon icon on the quick bar |
| Lock / release | T / MMB click | R3 | Lock button, tap |
| Switch target | Mouse wheel up/down (next / previous) while locked / Z, X | Right-stick flick while locked (> 0.7 within 0.15 s) | Swipe left or right on the lock button |
| Ping (co-op) | G | D-pad down | Long-press the map icon |
| Bag | I / Tab | Select | Top-right icon |
| Journal | L | Select hold 0.4 s, then a tab | Top-right icon |
| Map | M | Select, then a tab | Top-right icon |
| Pause / back | Esc | Start / B in menus | Top-right icon |

**Why these choices.**

- Mouse buttons carry the combat verbs, as in every PC action RPG. That frees Q and E from double duty and removes the J clash.
- Pointer lock removes the conflict between "drag to look" and "click to attack". Without pointer lock, MMB drag looks, so LMB is never ambiguous.
- On the pad, A interacts and B rolls, so the same button cannot both dodge and open a conversation.
- RT is the only heavy, so a single tap can never become a heavy by accident.
- **Migration.** Two of today's pad bindings change: A from dodge to interact, and X from attack to weapon swap. The keyboard R alias for lock moves to weapon swap. These changes are announced once, with a dismissible card, after the update. A setting called "Classic controls" restores the old pad layout (IN-01 flag).

**Rules that make it work in play.**

1. **Combat-safe interact.** While `combatT > 0` (3 s after any hit given or taken), talk, gather and doors need a 0.35 s hold. Revive and loot keep a tap. This stops a dodge-tap near an NPC from opening a dialogue mid-fight.
2. **Simultaneous inputs.**

   | Combination | Result |
   | --- | --- |
   | Block held + attack | Releases the guard for the attack; the guard returns after recovery if block is still held |
   | Roll during charge | Cancels the charge and refunds 50% of its stamina |
   | Sprint + light | Running attack (CB-13) |
   | Lock + sprint | Releases the strafe |
   | Two movement inputs (pad + keyboard) | Summed and clamped to 1 (today's behaviour) |

3. **Buffering.** One action can be queued, at most 0.25 s before the current action allows it. Today the code only queues a light attack after 45% of the previous one; V5 extends the same queue to roll and heavy. Nothing else buffers.
4. **Rebinding (IN-01).** Every action can be rebound per device and context. Binding a key that is already used in the same context asks to swap. Browser-reserved keys are refused: Ctrl/Cmd + W, T, N, R, L, Q, F5, F11 and Esc as anything but back. Bindings are saved under `veyrmarch.input.v1` (new key; old installs get defaults).
5. **Accessibility.**
   - Hold-to-block can be a toggle.
   - Charge can be a toggle (tap to start, tap to release).
   - There is an auto-lock on attack setting.
   - Every touch button can be resized 0.8–1.5× and the layout mirrored (U-07).
   - No action needs a chord.
6. **Multi-touch.** Four simultaneous pointers are supported: stick, look, attack and one more. Pointer capture per button is already in `Controls.tsx`. Stress acceptance is CL-02 (E2E spec §9).
7. **Focus and blur.** All held inputs clear on window blur and on `visibilitychange`; today's `onBlur` already does this for keys, the stick and block. Pointer lock is released on pause.

### 13.3 Combat: minimum viable first, then expansion

**Combat MVP (first PR series, CB-01…CB-08).** It proves the foundation on three families before scaling to six:

1. **Swept hits on marker windows** (CB-01). The weapon capsule runs from the `handslot.r` bone to the blade tip (tip length from item data). It is swept between the previous and current frame during `active`. A hit is registered if the swept capsule intersects a foe's hurt capsule (radius from `mobs.ts` `radius`, height from `height`). One hit per target per swing.
2. **Data-driven movesets** (CB-02) for **sword, mace and spear** (the three most distinct reaches and tempos). Other families temporarily map to the nearest: dagger → sword, axe → mace, greatsword → mace with greatsword stamina.
3. **Poise and stagger** (CB-03) for player and foes.
4. **Parry → riposte**, and **guard break** (CB-04).
5. **Hit reactions** from direction (CB-05). The KayKit has only `Hit_A`, so CB-05 adds procedural directional additive offsets until real clips arrive.

**Expansion (CB-09…CB-16):**

- dagger, axe and greatsword movesets;
- charged and running attacks;
- crits as poise hits;
- backstabs;
- finishers;
- weapon swap;
- equip load;
- family specials.

**Family identities (how each changes decisions).**

| Family | Decision it creates |
| --- | --- |
| Sword | Default answer; rewards parry timing (riposte ×2) |
| Dagger | Commit to closeness; reposition for backstabs; quickstep instead of roll |
| Axe | Wide arcs beat groups and shields; slower recovery punishes misses |
| Mace | Break guards and poise; slow; wins against armoured and skeleton foes |
| Spear | Fight at 2.7 m; brace against chargers; weak when crowded |
| Greatsword | Trade hits through hyper-armour; huge stamina cost; can block without a shield |

**Data schema** (`items.ts`, per family; values as in §6.2, all starting data):

```ts
type Moveset = {
  light: AttackDef[]; heavy: AttackDef; charged?: AttackDef; run?: AttackDef;
  special?: "riposte" | "quickstep" | "cleave" | "slam" | "brace" | "hyperArmour";
};
type AttackDef = { clip: string; stamina: number; dmgMul: number; poise: number; reach: number; arc?: number; hyperFrom?: number };
```

Timings come from `clips.json` markers, never from this schema. Server prices use the same `dmgMul` (`vm_boss_hit`, MP-07).

The code form of this schema, with the `HitEvent` one connecting blow produces, is `web/src/game/systems/combat/types.ts`; the timing accessor (`hitWindow`, `trail`, `sfxAt`, `steps`, `speed`) is `web/src/game/engine/anim/markers.ts` (CB-00).

**Damage formula** (unchanged in structure):

`strikeDamage(weapon) × level power × dmgMul × modifiers × marks × (crit 1.75) × (opening 1.25, or dagger backstab 2.0) − armourCut`

The formula stays where it is in `rules.ts` so its tests keep working.


### 13.4 Combat values validated against health, armour and progression

**Current timing and cost model** (`Game.ts` `attack()` ≈ line 2361, `resolveSwing()` ≈ line 2390, `rules.ts` `strikeDamage`):

| Attack | Duration (× family `swingScale`) | Damage moment | Damage | Stamina |
| --- | --- | --- | --- | --- |
| light1 / light2 | 0.38 s | 36% | weapon × level power (1 + 0.03 × (L − 1)) × 0.92–1.08 | round(`stamLight` × 1.4 + 2) |
| light3 | 0.50 s | 42% | × 1.2 | round(`stamLight` × 1.4 + 2) |
| heavy | 0.62 s after the charge | 30% | × 1.6 (`strikeDamage`) | round(`stamHeavy` × 1.3 + 2) |

Other rules:

- Combo window 0.45 s; queue after 45%.
- Crit chance from talents, ×1.75.
- Opening (staggered, or struck from behind while the foe is idle, telling or recovering) ×1.25.
- Parry: block pressed less than 0.22 s (+ Mark) before a parryable hit.

`swingScale` by family:

| Dagger | Fists | Sword | Spear | Mace | Axe | Greatsword |
| --- | --- | --- | --- | --- | --- | --- |
| 0.82 | 0.85 | 1 | 1.05 | 1.1 | 1.12 | 1.28 |

Player health is 100 + 9 × (L − 1). Armour cuts a hit by defence / (defence + 60).

**Validation at the level the player actually has** (fight-start levels from the quest map §5.1, "typical main path" profile; weapon is the one normally owned at that point):

| Act | Foe (`mobs.ts`) | Foe HP | Player level | Weapon (damage) | Light hit | Lights to kill | Heavies to kill | Foe's main hit | Hit as % of player HP | Hits to kill an unarmoured player | With 30 defence |
| --- | --- | ---: | --- | --- | ---: | ---: | ---: | ---: | ---: | ---: | ---: |
| I | wolf | 34 | L3 | copper sword (14) | 15 | 3 | 2 | 11 | 9% | 11 | 17 |
| I | goblin | 30 | L3 | copper sword (14) | 15 | 3 | 2 | 9 | 8% | 14 | 20 |
| II | bandit | 55 | L8 | iron sword (19) | 23 | 3 | 2 | 11 | 7% | 15 | 23 |
| II | black wolf | 80 | L8 | iron sword (19) | 23 | 4 | 3 | 17 | 10% | 10 | 15 |
| III | drowned | 120 | L11 | steel sword (26) | 34 | 4 | 3 | 20 | 11% | 10 | 15 |
| III | black guard | 170 | L11 | steel sword (26) | 34 | 6 | 4 | 24 | 13% | 8 | 12 |
| III | keep knight | 260 | L12 | steel sword (26) | 35 | 8 | 5 | 32 | 16% | 7 | 10 |
| IV | skeleton | 150 | L16 | black-iron sword (33) | 48 | 4 | 2 | 26 | 11% | 10 | 14 |
| IV | undead knight | 380 | L17 | black-iron sword (33) | 49 | 8 | 5 | 42 | 17% | 6 | 9 |

**What the numbers say, and the V5 rules that follow.**

1. **Normal foes die in 3–8 light hits; the player survives 6–23 hits.** That is forgiving but not broken. V5 does **not** raise foe damage globally. Danger comes from tells, groups and poise (CB-03, EN-01), not from bigger numbers.
2. **Armour is the main survival lever** (6 → 9 hits for the undead knight). CB-12 (equip load) must therefore cost roll timing rather than defence, or heavy armour becomes the only choice.
3. **Stamina allows about 6 light swings from full at L1** (iron sword: 16 per swing against 100 stamina) **and a roll costs 20**. The MVP movesets (CB-02) keep each family's sustained stamina within ±15% of the sword's over a 10 s exchange. Otherwise the slow families can't afford to roll.
4. **Family identity comes from timing, reach and poise, not damage per second.** CB-02 acceptance includes a DPS check: each family's damage per second against a 0-defence dummy stays within ±12% of the sword's. Burst and reach vary; sustained output does not.
5. **Poise targets (CB-03).**

   | Foe | Light hits to stagger | Heavy hits to stagger |
   | --- | --- | --- |
   | Wolf, goblin | 1 | — |
   | Bandit, drowned | 2 | 1 |
   | Black guard | 3 | 2 |
   | Keep knight, undead knight | 5 | 3 |

   Mace and greatsword deal +60% poise. Bosses use immunity windows (MP design §4.5) instead of large poise bars.

### 13.5 Enemy behaviour specification (testable rules)

The state machine extends `mobs.ts`: `idle → (patrol) → alert → chase → tell → active → recover`, plus `search`, `retreat`, `stagger`, `dead`.

| Behaviour | Rule (parameters as data) | Test |
| --- | --- | --- |
| Sight | Cone 120° × `aggro` m (existing radius); blocked by `env.col` walls | Unit: a foe behind a wall does not see |
| Hearing | Sprint 20 m, combat 15 m, walking 6 m; night ×0.75 | Unit |
| Alert | 0.6 s "?" with a sound before chase; allies within 10 m alerted (exists) | Harness |
| Search | Lost sight > 2 s → go to last seen point, look 6 s, return home | Harness |
| Patrol | Optional route in spawn data (2–4 points) | Harness |
| Ambush | Crocs submerged and drowned in mud until 6 m; bubble tell 1 s before rising | Harness |
| Attack tokens | ≤ 2 attackers commit at once (per player in co-op); others circle at 4–6 m | Unit + harness |
| Flank | Wolves and hounds take positions 90–150° from the target's facing when tokens are full | Harness |
| Retreat | Casters keep `keep` distance; flee to 10 m when the player closes and return | Harness |
| Shield line | Black guards and undead knights within 6 m form a line facing the player | Harness |
| Summoner | Necromancer raises 2 skeletons every 15 s, at most 4 alive | Unit |
| Support | Standard Bearer: dead within 10 m +20% damage; Confessor chant heals dead 2%/s, interrupted by a heavy or Ember | Unit |
| Elites | Hyper-armour on their heavy; named; one unique attack each | Harness |
| Night | Wolves +1 pack member, Wasteland dead +15% damage at night; announced by a howl/bell at dusk | Harness at hour 22 |
| Reaction to style | Within one fight only: a foe parried twice uses that attack 50% less; shields raise vs three consecutive light hits | Unit |

**Fairness rules:**

- No hidden damage increases.
- Every attack has a tell of at least **0.35 s** (bible §11.7; this replaces the V3 "300 ms" in the retired K-04) and a sound. Measured today: the shortest foe tell is 0.42 s (wolf/hound pounce and bite, `play/mobs.ts`).
- Unparryable attacks carry the red tell.
- Night and region changes are announced.


### 13.6 Bosses: current behaviour, targets and tests

**Method.**

1. **BS-00 first.** Devin records every attack's current tell, active and recovery times, damage, range, phase and parryability from the code into `web/src/game/data/bossTables.ts`. The modules then read from it, with identical behaviour proven by a seeded harness.
2. **Fight-start levels.** These replace V4's L5/L10/L14/L20, which were *act-end* levels including the boss's own XP and so overstated the player's level at the fight by 2–4 levels. Values are from the quest map §5.1; "typical" is main quests plus 75% of each zone's foes.

   | Boss | Main path, 50% of foes | Typical | Completionist |
   | --- | --- | --- | --- |
   | Cookie | L2 | **L3 (118 HP)** | L4 |
   | Boe | L7 | **L8 (163 HP)** | L10 |
   | Finlay | L11 | **L11 (190 HP)** | L14 |
   | Grave King | L15 | **L16 (235 HP)** | L19 |

3. **Damage rule.** Shipped damage stays unless a test band fails (BT-*-04, E2E bands). Any change goes into `bossTables.ts` and is reported with the before value. Percentages below are of the typical-profile health.
4. **Tell minimum** is 0.35 s, as for foes. Unparryable attacks use the red tell.

**Cookie** (280 HP; `play/boss.ts`). Current values:

| Attack | Tell (current) | Damage | Share of L3 health | V5 change |
| --- | --- | --- | --- | --- |
| Peck | 0.60 s | 14 | 12% | None; it stays parryable and opens a riposte |
| Belly slide | 0.75 s | 16 | 14% | Dizzy 1.5 s after a miss (BS-02) |
| Bow → spin | 0.80 s | 10 per 0.45 s tick | 8% a tick | Cap at 3 ticks a spin, at most 30 (25%) |
| Eye-beam | 0.90–0.95 s | 18 | 15% | Blocks are broken after 1.0 s |
| Wind-up slam | 1.15 s | 22 | 19% | None |
| Falling toy blocks (perch) | Decal | 15 | 13% | None |
| Call | 1.2–1.4 s | 2 toy soldiers (3 in phase 3) | — | None |

Phases at 70% and 35%; weak to fire; a heavy from behind ("back-stitch") staggers (shipped). **The fight teaches** that a parry opens a riposte, and to read a long tell and step out.

**Boe** (520 HP; `play/bosses/boe.ts`). Current values:

| Attack | Tell | Damage | Share of L8 health | V5 change |
| --- | --- | --- | --- | --- |
| Charge | 0.60 s | 14 | 9% | None |
| Pounce | 0.70 s | 18 | 11% | None |
| Collar pulse (unblockable ring) | 0.95 s | 15 | 9% | Collar weak point exposed for 2 s after each pulse, ×1.5 (BS-03) |
| Dive (phase 3) | 0.90 s | 22 | 13% | Dizzy 1.5 s on landing (shipped); keep |
| Stick snap (fetch) | 2.5 s fuse | 12 | 7% | None |
| Nip | 0.45 s | BS-00 records | — | Parryable; riposte |
| Lick | — | Small heal | — | None (false safety, shipped) |

**The fight teaches** to roll *through* the ring rather than away from it, and that a dizzy enemy is the time to strike.

**Finlay** (1,100 HP; `play/bosses/finlay.ts`). Current values:

| Attack | Damage | Share of L11 health | Notes |
| --- | --- | --- | --- |
| Combo | 16, last hit 22, +2 per phase | 8–12% | Parryable |
| Riposte from his guard | 22 | 12% | Parryable; staggers him |
| Leap slam | 24 + 3 per phase after 2 | 13% | |
| Slam | 30 | 16% | |
| The rite | 42 + a circle hazard | 22% | Line "Smell my fingers." is shipped text |

V5 change (BS-04): two of eight floor segments fall at each phase change. **The fight teaches** that mashing into his guard is punished, and to vary the rhythm.

**The Grave King** (1,800 HP; phases at 65% and 30%). A new module that replaces `graveking.ts`, which today constructs a recoloured `Finlay`.

| Approval basis | Content |
| --- | --- |
| **Approved canon** (`MASTER_GAME_DESIGN_BIBLE.md` §6.4, §22.5) | <ul><li>"He still takes roll"</li><li>Intro "Names. If the player has marked graves, he hesitates one beat"</li><li>Phases "court of bones, personal duel, mass call"</li><li>"Naming graves before the fight reduces add count"</li><li>Arena "throne of femurs, circling spectral court"</li><li>Weak to holy and fire</li><li>Rewards Grave King's Blade, Soulbreaker, Crown Shard</li></ul> |
| **Shipped** | The naming system (`data/naming.ts`: six graves, solo only) |
| **Unapproved** (D18; behind flags, default off) | <ul><li>Spoken attack words ("Present.", "Guilty.", "Absent.", "Kneel.", "All rise.")</li><li>The "Last roll" reading the player's name</li><li>Speaking a carried name at the dais to break the ward</li><li>The ending in which the roll stops at the player's name (P2)</li></ul> |

**Default fight** (complete without any unapproved content; BS-01):

| Attack / mechanic | Phase | Tell (non-verbal by default) | Tell s | Damage (share of L16 health) | Parry | Counter |
| --- | --- | --- | --- | --- | --- | --- |
| Roll-call | 1 | Bell toll + sceptre point at a niche | 1.0 | One courtier rises every 12 s; at most 4 − (graves laid ÷ 2, rounded down), minimum 2 | — | Kill it; standing on its niche for 2 s stops a re-rise |
| Brazier ward | 1 | Braziers burn blue | — | Throne immune while both braziers burn | — | Break each brazier: 3 heavies or 2 Embers (fire weakness, approved) |
| Sentence | 1 | Sceptre sweep + low choir note | 1.2 | 28 (12%) line of grave-fire | No (red) | Sidestep |
| Descent | 1 → 2 | Stands from the throne | 2.0 | — | — | Phase change; invulnerable |
| Sweep | 2 | Blade drawn back, bone creak | 0.9 | 47 (20%) wide arc | No (red) | Roll through or back off |
| Kneel | 2 | Bell + raised hand | 1.0 | 1 s forced kneel to players in a 70° front cone, then a follow-up of 35 (15%) | — | Roll at the bell, or be behind him |
| Sceptre throw | 2–3 | Arm cocked | 0.7 | 24 out and back (10%) | Yes, on the return | Parry the return: 2 s stagger |
| Mass call | 3 | Three bell tolls | 1.5 | Every remaining courtier rises; he retreats behind a bone ward | — | Kill the courtiers to drop the ward (default) |
| Final stand | 3 (below 10%) | Long bell + crown glows | 2.0 | 70 (30%) unless interrupted | — | Any heavy or Ember interrupts |

**Naming pay-off (approved).** Each pair of graves laid in the Wasteland removes one courtier from the roll-call cap. If any grave is laid, the intro has a 1 s hesitation beat. No new text is needed: the beat is a pose and a held bell.

**D18-gated extras (BS-06, flag `veyrmarch.ff.gk_lore`, default off).**

- Spoken attack words as subtitled lines.
- The dais naming: speaking a carried name breaks the mass-call ward at once.
- "Last roll" reads the player's name.
- The P2 ending.

With the flag off, every one of these mechanics still exists in its default, non-lore form, so the fight is identical in difficulty.

**The fight teaches** everything at once:

- adds must be managed (roll-call);
- the arena matters (braziers);
- read big tells, not fencing (sweep, kneel);
- parry still pays (the sceptre return);
- exploration helps (the names).

**It differs from Finlay** in four ways: a seated first phase, area denial instead of fencing, adds as a core mechanic, and the arena objects.

**Boss acceptance tests** (all four bosses, solo and n = 2, 4; E2E spec §7): BT-<boss>-01..06, plus these per-phase checks.

| Check | Pass condition |
| --- | --- |
| Phase health threshold | The phase changes within ±1% of the specified health |
| Attack mix | Every attack listed for a phase appears at least once in 3 minutes of seeded bot play |
| Tells | Each tell lasts at least the listed duration (frame log) |
| Damage | Each hit deals its listed damage ± 8% (the variance in `strikeDamage`) before armour |
| Exploits | The boss cannot be damaged from outside the arena; it never gets stuck on geometry for more than 3 s (watchdog); it never stays invulnerable for more than 6 s |
| Grave King, roll-call cap | 4 / 4 / 3 / 3 / 2 / 2 / 2 courtiers with 0, 1, 2, 3, 4, 5 and 6 graves laid |
| Grave King, `gk_lore` flag | Off: no subtitle from the unapproved list is ever shown (string check) |

**Co-op versions:** MP design §4.4 and §12.

### 13.7 Weapon switching and loadout

Two quick slots: the main weapon and one alternate of any family. Swapping is a 0.3 s action, cancellable into a roll after 0.15 s. Bindings: R / pad X / the weapon icon on the touch quick bar (§13.2). Ember and quick heal have their own buttons. The swap state is saved as `alt_uid` on the character (an additive field).

### 13.8 Difficulty and accessibility options (solo)

**Default difficulty is today's**; nothing changes for existing players. Options in Settings:

- **Story:** damage taken −35%, tells +20%.
- **Standard:** today.
- **Unshriven:** endgame mode only.

Also:

- hold-to-block or toggle;
- auto-lock on attack (bible default on; can be disabled);
- camera shake 0–100%;
- hit-stop on/off (on by default; bible);
- subtitles always on for boss lines;
- colour-blind-safe tells (shape plus sound, never colour alone).

### 13.9 What is deliberately not built

- free jump;
- bows before the campaign is complete;
- eight status effects (only rot, burn and dread);
- cover-taking AI;
- radiant quests;
- daily resets;
- PvP;
- mounts.

