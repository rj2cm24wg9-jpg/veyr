# Changelog

## Unreleased

### The room you build works from the inside

- Indoors, your own bed now rests and mends you; a chest moves one of a thing or all of it; a home station opens straight on Crafting.
- A roof or floor can go on over furniture, a floor can no longer be salvaged from under it, and an upgraded station gives back half of its upgrade too.
- Walls and roof panels meet without slits of sky, the ceiling is no longer a black slab, and the builder is not covered by the quest tracker.

### Single player warns before a reload loses what you just did

- An item gathered, a craft or a quest step in the last few seconds before a reload or a closed tab was lost without a word: the save takes a moment (a compressed copy of the whole world), and a page that is going away does not give it that. Now, while such a change is not yet on the device, the browser asks before leaving ("Leave site?"). Stay, and the save finishes within a couple of seconds; leave, and you chose to. Where you stand and the play clock alone never ask: they are written on leaving as before.

### The Archer Discipline opens (DISC-02)

- The journal's Archer shelf was closed, waiting for the bow. It is open now, with two Techniques that, like the others, are never bought: they open with the level and with the Deadeye Mark (arrows landed on foes).
- **Steady Draw** (level 8, Deadeye I): a full draw carries 4 metres further and lands 25% harder. Quick loosing is unchanged.
- **Quick Nock** (level 14, Deadeye II): rolling through an attack readies your next arrow; loosed within 3 seconds, it is a certain critical. It is spent with the arrow, whether or not it lands.
- Both take a focus slot like any other Technique, so a character still chooses what kind of fighter to be today.
### A room you can live in

- **Sleep in your own bed.** Under a roof with walls all round, a built bed mends you and moves the clock on: to morning by night, two hours by day. In the open it still sets your home, and says what the room lacks.
- **Prompts say what will happen.** The bed says whether you will sleep or rest, the chest how full it is, and a homestead bench opens the bag at Craft.
- **Finish a furnished room.** A bench or chest no longer refuses the wall beside it or the roof above it, and a wall is aimed past the furniture in front of it.
- Single player only, with no change to saved homesteads. Route: `web/scripts/homestead-interior.mjs [--touch]`.

### Building through your own eyes (B01)

- Building now works properly in first person. Press B, look at the ground and click: the mouse keeps turning your head, the wheel picks a piece, R or right click turns it, X salvages. Before, build mode let go of the mouse and the piece followed the cursor.
- The preview lands where you are looking on any hill. It used to aim at sea level, so on high ground it slid away from the crosshair.
- The preview shows the real piece, tinted green or red with its edges drawn, and says why a spot is refused beside the crosshair. A piece starts out facing you, a chest goes in front of a wall and not behind it, and nothing can be placed out of sight.
- Walls are solid wherever they stand. A wall on ground higher than 2.4 m could be walked straight through.
- Roads, the castle door, shrines and other protected places refuse new pieces, and so does a tree or rock anywhere under a piece. Everything already built stays, can be salvaged, and the old homestead plot is as free as before.
- On a phone held sideways the build panel is smaller, so the piece being placed is in view.

### Ore seams show what is left in them

- Every ore seam is a new rock studded with eight lumps of its ore. Each blow rocks it and knocks lumps off, so what is left can be counted at a glance; gems stand as crystals.
- The last blow drops the rock into a heap and throws up exactly the ore it paid, which hangs turning before it is gathered.
- The pick opens the rock where it lands: a hollow that deepens with every blow, with cracks running out from it and the nearest ore falling first. The ore sprouts again from that side, and the hollow closes as the seam returns.
- Each ore answers the pick in its own way. Loose stone and coal jump and crumble; iron and harder hold fast, glow in the wound and burst wide; gems ring, light running from crystal to crystal.
- Ore knocked loose lies at the foot of the rock, so the work done is there to count. The blow that breaks the seam sweeps it all up, and what the seam pays leaps from where it lay.
- Each blow makes the stone round the wound jump. The last one bursts the rock apart in chunks that tumble into the heap, and when the seam returns they climb back from the foot up and lock together. A reload keeps the wound where it was struck.
- A spent seam is a heap of cold ash. Ore then sprouts on it a lump at a time over the respawn, while the heap swells and its colour climbs from the foot, so how far along it is shows at a glance. When it is ready it heaves back up, and a slow gleam passes over ore that can be worked. A reload finds the sprouts where they were (kept with the character on the device).
- Every blow sounds the rock, and the nearest seam your pick can work answers: sparks of its ore's colour run over the ground toward it, more of them abreast for richer ore, and it beats like a struck bell with motes rising over it. Break a seam and the trail stays long enough to walk by. If all are spent, it points to the one due back first.
- A renewing seam now begins with glints that wink in the rubble before they swell into ore.
- Lanternvein has its spoil tub back on the rails. It rolls up to the seam you are working and the waste rock of every seam you break goes in, flecked with that ore. The fifth load fills it: it runs to a tip beside the rails, is turned over in front of you, and comes back empty. There is one tip among the first copper seams and one in the Violet Lode, and the heap at each grows with every tub you send it. The rails now go on past the Deep Gallery to the last seam in the mine. You hear it too: wheels over the rail joints, heavier the fuller it is, rock landing in the box, and the load sliding out. The tub, the heaps and buffer stop are solid: you walk round them, and a rolling tub shoulders you off the rails. It is a picture of the work done; what a seam pays goes to your bag as before.
- You can ride the spoil tub. Stand beside it, look the way you want to go and press the key: you step up on the board at its tail and it carries you over its load down to the last seam, or back up to daylight. Push along the rails to go faster than you can run, push back to turn round, push aside or roll to step off. What is in the tub stays in it, and other players see you go by on it.
- Ore on a gallery wall no longer fills the screen when the camera backs into it. Nor does the camera jump up among the stalactites when you stand with your back to the end of the rails.
- Hits, yields, respawn time and saves are unchanged. Same draws as before and no more triangles. The rocks are original work (`tools/asset-pipeline/ore_seam.py`).

### Light, surfaces and air (rendering upgrade)

- Every tier: nearly everything in the world is now a physically based material, so brass, steel, wet stone, wood and cloth each answer the light in their own way. The image-based light turns with the game's sun, so highlights agree with the shadows. Haze follows true distance, turns bluer far off and warms toward a low sun. On Low, matt surfaces still use the cheap lighting program and no draw call is added.
- Medium and High: stone, planks, plaster, shingle, thatch, bark and flagstone have relief and uneven shine, made on load from the textures the game already ships (nothing new to download).
- High: contact shadows where things meet the ground, reflections of the real scene in water and polished surfaces, temporal anti-aliasing (the shimmer in distant leaves is gone) and motion blur that follows both camera and moving bodies. Settings has a Motion blur switch, and it stays off when your device asks for reduced motion.
- Known limits: swaying leaves, crowds and the companion dog blur with the camera only, and first-person hands are drawn after these effects, as before.

### The realm keeps Ember-Touched, Trail-Counted and Deadeye (MARKS-02)

- In a realm, the three newest Marks are now counted by the realm, as the others are, instead of by the device alone. Foes burned by Ember and arrows landed are reported as they happen, at most once every 0.3 s each, so they do not crowd out a parry or a roll. A gather by hand counts only once the realm has granted it, and only once per gather.
- Nothing earned is lost. A character synced before this hands its burns, gathers and arrows over once, taken only where they are higher than the realm's own. An older game client is not mistaken for that hand-over. On a realm still running older SQL, the device's own counts stand as before.
- Live realms need `web/server/migrations/MARKS-02_realm_marks.sql` (generated, safe to run twice).

### The road remembers too (NPC-04)

- Castellan Voss, Elspeth and Holt in Harrenvale, and Mother Phem and Liss in the Mire, now have something to say about each boss that falls after the one they already spoke of, up to the Grave King. Before, each of them only ever reacted to a single boss. They say it once, before their usual line, and only about the latest boss down.

### Hearthfen hears what you did (NPC-03)

- Hearthfen's people now have news of each boss you put down: Mara, Old Penn, Captain Bramble, Sera, Corrin, and Harl, Edda and Old Mabry each say something about the latest one (Cookie, the Warden Bram, Boe, the Black Knight, the Grave King), once, before their usual line. Before, the village said the same things however far you had gone.
- Walk up to someone holding a boss's weapon (Cookie's Blade or Pickaxe, Smacko, Bram's Thorn Maul, the Heartwood Hatchet, Finlay's Longsword, the Grave King's Blade, the Crownbreaker Axe, the Soulbreaker Pickaxe) and they notice it once: "Is that Cookie's? Put it away, the children will see." The children and Tanic do not.

### After the Grave King, the quest line still says something

- With the main road walked and no one offering work, the quest tracker used to go empty. Now, if Bram still stands in the Giant Forest, it points you at him (optional, and it says so). Once he is down too, it says the Grave King is dust and the road goes on in a later chapter.

### After Finlay, the road to Caldus is marked

- With Finlay down, the objective now names Brother Caldus and the Undead Wasteland and marks the stair down from the Keep. Before, it said "Speak to the quest giver" with nothing to follow.
- A boss prize that lands while you are talking (a party member's killing blow, say) now waits until the talk ends. Before, it cut the talk short and a quest you were being offered was not taken.

### Hand-ins point at where to get more

- While a quest asks you to bring something and the bag is still short, the objective marker now points at the nearest place in the land you are in to get more: a vein or plant that gives it, or a foe that drops it (zombies for Caldus's tallow, the dead for grave dust, copper veins for Mara). With enough in the bag it points at the one who asked, as before. Where nothing nearby gives it, the marker stays on them.

### Villagers stop repeating themselves (NPC-02)

- A villager with no quest business now works through everything they have to say before saying any of it again, and never says the same line twice in a row. Before, each talk was a fresh random pick, so the same line often came back straight away. Each villager keeps their own place; lines that change after a boss falls start fresh.
- Villagers now notice the moment: rain, a storm, snow or fog over open ground, the dead of night, first light, or you coming to them badly hurt. They say it once and not again until something changes. A Mark remark still comes first, and the rumour of a hidden place still comes when there is nothing else to say. Tanic, quest talk and the scripted answers (Bran, Merren, the gate guards, the children) are unchanged.

### Follow a quest from the Journal

- Each open quest in the Journal has a Follow button. The objective line and its marker then follow that quest instead of the main road, so Caldus's side work in the Wasteland (Last Rites and his three missions) can be played with guidance while The Grave King is open. Tap Following to go back to the main road. The choice is kept per character on the device; when the followed quest is finished the objective returns to the main road by itself.

### Chapter II: Caldus and the bone gate

- Taking The Grave King from Brother Caldus no longer tells you to "go down into the Wasteland" (you are standing in it) and then to "find the living priest" (you are speaking to him). The talk carries straight on and the objective moves to the road's dead.
- "Open the bone gate" now marks the Grave Confessor. Other steps that end when a named foe falls (the kennel master, the armoury captain) mark that foe the same way, or the road toward its land.

### Deadeye: the archer's Mark

- A new Mark, Deadeye, is earned by landing arrows on foes (40, 160 and 420 arrows for ranks I to III). Each rank makes arrows land harder: 5%, 10%, then 15%.
- It shows in the journal with the other Marks, has its own title, village talk and belt charm, and is kept on the device like Ember-Touched and Trail-Counted, so it needs no change to the realm.

### The first twenty minutes: Hearthfen before the castle

- After Tanic has seen your knife, the objective no longer sends a new character straight to Cookie's Castle. It leads them through what Hearthfen already offers, one thing at a time: Sera's wolves (the first real fight), a Stone Pick at the workbench, Mara's copper, then a Copper Sword at her forge. Then it points at the castle. The castle road is never shut; a character who is already well armed, has found the castle, has left Hearthfen's land or is level 5 gets the old objective.
- While materials are missing, the objective lists what is short and marks the nearest place to gather it; when everything is in the bag it marks the bench or forge.
- Hunt objectives now mark the nearest living quarry in the land you are in.
- A felled wild animal counts for a hunt once its carcass is dressed. The objective now says so and marks the carcass while one is waiting ("Dress the wolf"), so the counter no longer seems stuck.

### Sky glare and Wasteland haze

- Looking toward the sun no longer washes the screen white: the sky's brightness now rolls off above the sun's glow, the daytime halo is narrower, and bloom and light shafts take in less of the sky.
- The Wasteland's haze is thinner and darker and now dims with the sun, so the land no longer glows pale at night. Other lands' mist also follows the sun down.

### Living weather

- The sky now changes by itself: fair spells, cloud building over, rain, the odd thunderstorm, and mist at dawn. Each land has its own lean (the Mire is wet and misty, the Kingsroad drier and windier, the Black Keep never dries, no rain falls on the Wasteland's ash).
- Cloud dims the sun, greys the sky and hides the stars; rain falls in proportion to the front and leans with the wind; grass and trees sway harder as the wind rises; mist thickens the air; lightning lights the land and the thunder follows a moment later. Rain is heard on the roof indoors, and birds and crickets fall quiet under it.
- A short line tells you when the weather turns.
- Everyone in a shared world sees the same weather. It is worked out from the world's day and hour, which the realm already shares, so nothing new is stored or sent.
- With "reduce motion" set on the device, lightning does not flash the screen.
- Scripted test and benchmark runs keep each zone's fixed air, so their captures stay comparable (`?weather=live` turns the changing sky on there).

### Trading and dropping between players (server side, switched off)

- The realm can now move items between two players, and let a player put items on the ground for others. Every rule is checked on the server: both sides must accept the same version of the trade, any change to an offer clears both acceptances, and the items move together or not at all. Crowns trade like any other item. Soulbound items, keys and worn gear cannot change hands, and the limit of four healing items still holds.
- A dropped stack belongs to whoever dropped it for 30 seconds, then anyone standing by it may take it (one player gets it). It is gone after 5 minutes.
- Nothing shows in the game yet: there is no trade window, and the realm's `trading` switch is off until there is one.
### Graphics overhaul, stage one: ground, the mine, the Grave King

- Every outdoor ground now has a surface: turf, soil with pebbles and rock, blended per vertex with their own relief (one mesh, one draw, no new files).
- The Lanternvein Mine is rebuilt as a real cave: walls that close in, chambers that vault, stalactites, stalagmites and columns, and light baked into the rock from lamps and crystals so nothing is black. Two places are new off the rail line: the Still Water, an underground lake east of the Deep Gallery, and the Amethyst Hollow, a crystal grotto up a crawl behind the Abandoned Cut, with a cache in it. Seams, spawns, the rails and the deep roof-fall are where they were.
- The Grave King wears his own regalia in place of the stock skeleton's helmet: crown, high collar, pauldrons, a split breastplate, tassets, a cloak in rags and the spears still in his back. The fight is unchanged.
- The cave kit and the regalia were modelled in Blender by script (`web/scripts/cave01`, `web/scripts/boss01`): three small files, 3,501 triangles in all, vertex colour only.

### Chapter II online

- Shared worlds now open the road down from the Black Keep to the Undead Wasteland and the Dead Citadel once Finlay has fallen, with The Grave King, Last Rites and Caldus's three party missions. The realm says it carries Chapter II (`vm_content`), so an older realm keeps the roads shut instead of breaking. Naming the dead stays in Single Player for now.
### Wildlife: deer, rabbits and wolves that behave like animals

- Deer graze, stroll and rest, lift their heads when someone comes near, and bolt as a herd. A creeping player gets much closer than a running one. Rabbits nibble, freeze, then run in short zig-zag bursts and hide. Wolves stay wary: a lone wolf away from its ground follows at a distance, and a wolf turns on you on its own ground, with its pack, when you are hurt, or when you come too close.
- Rabbits are new, in Hearthfen, the Medieval Kingdom and the King's Hunting Grounds (no experience; they are food).
- Hunting uses the existing weapons. A felled animal leaves a carcass: kneel to dress it once for meat, hide and bone (`mat_meat`, `mat_leather`, `mat_bone`). The realm pays each carcass once, whoever asks and however often; a carcass left alone spoils after a couple of minutes, and the hunter is still credited with the kill.
- Each land has a population cap, a new animal appears a few minutes after the last one is gone, out of sight of players, and never in water, on cliffs, in buildings, in Hearthfen village or underground. Calm animals far from every player think less often.

### Marks: no class, only evidence

- Ten marks with three ranks each, earned by what a character actually does (kills by kind, parries, rolls through attacks, falls, bosses, crafting, lands walked). Each rank makes them better at the thing that earned it. Shown with progress in a new Marks tab of the Journal and announced by a banner. Existing characters are marked from the record they already have.
- Villagers remark on your strongest mark the first time they see it (30 lines, one per mark and rank), ahead of their usual line. Quest talk is left alone.
- A roll that passes through a blow slows the world for under half a second.
- Bestiary ranks: Known at one kill, Studied at 10 (health, fire weakness, spoils), Mastered at 50 (every blow and its warning time). A beaten boss is fully known.
- Fixed: the spot where an ore wall stood no longer stays solid once the wall is broken, and in a boss rematch only the boss's own blows hit 30% harder, not its helpers'.
- Finlay now fights in a modelled suit of black plate with clip animation, and the modelled helmet comes off with the code-built one in phase two.
- Save to file / Load from file on the single-player character list: the whole save (characters, worlds, marks, journal) as one file, to back up or move to another device. Loading replaces the save on that device after a confirmation.
- A character's codex (marks, bestiary, deeds, places, names, ore walls) is now kept inside the single-player save as well as in browser storage; whichever was written last is used, so older characters keep everything.
- Offline play: the game now keeps the files it has loaded on the device, so a single-player world opens with no connection after one visit online. Lands not yet visited online may be missing their models until you are back on a connection. Shared worlds still need the network.
- Mining gates: five ore walls, one in each outdoor land from Hearthfen to the Wasteland. Each wants a better pick than the last (Stone, Copper, Iron, Fangbreaker, Soulbreaker) and pays out the hoard sealed behind it. Single-player worlds only.
- Naming the dead: six graves in the Undead Wasteland still carry a name. Take one up and the next skeleton, zombie, drowned, crypt dead or undead knight you strike hears it and lies down in one blow. Each name pays 40 crowns; the sixth pays 300 and two Last Rites. Single-player worlds only.
- Boss rematches: stand where a beaten boss fell and call it back. It returns with half again its health and hits 30% harder; beating it pays half its crowns and gilds its trophy on your rack. Only offered when you are alone in the world.
- Trophy rack by your door in Hearthfen: four pegs, one for each boss. Beating one hangs its trophy there (music box, collar, helm, half a crown), and looking the rack over tells you what each is.
- Marks show on the body: each earned mark strings a charm round your shoulders (a fang for beasts, a bone for the dead, a coin for men, and so on). Charms grow with rank and glow at rank III.
- Character card at the top of the Marks tab: your name, the title your strongest mark has earned you (30 titles, "the Unmarked" until then), and your record: level, mark ranks, foes and great ones felled, times buried, blows turned and slipped, lands walked, hidden places found.
- Cold open: a brand-new single-player character starts on the Kingsroad at night facing an undead knight that cannot be beaten. Struck down, run off, or after 45 seconds, they wake in their bed in Hearthfen. It is not counted as a death and does not repeat. Existing characters and shared worlds are untouched.
- Rumours and hidden places: villagers pass on one rumour each per visit, pointing at one of the 11 hidden caches (this land's first). A new Places tab in the Journal keeps what you have heard and found, and finding one raises a banner.
- Game direction review, 40 ideas, priorities and staged plan: Docs/programme/GAME_DIRECTION.md.

### Phase 2: the RPG (web, in progress)

- Zones on one coordinate line (Hearthfen, Cookie's Castle, the Medieval Kingdom, the King's Hunting Grounds, the Royal Kennels, the Dark Mire, the Black Keep), each its own download, built the first time someone goes there; one world runner per zone.
- XP and levels (to 20) with health, stamina and strike power; crowns, shops that buy and sell; armour slots (head, chest, hands, legs, feet, shield, trinket) with set bonuses; rarity from Common to Unique; weapon families (dagger, sword, axe, mace, spear, greatsword) with their own speed and reach; eight crafting stations.
- Data-driven quests (main road and side work) with a journal and tracked objective; KINGDOM UNLOCKED when the Green Gate opens.
- Shrines and fast travel between discovered shrines; waking at the last shrine you rested at.
- Every boss (Cookie, Boe, Finlay) shares one interface: one runner simulates the fight, the server prices every blow against one pool whose size grows with the number of fighters, and personal hazards (Finlay's finger rite) are judged on each player's own client.
- Server: per-boss health pools, quests, shops, travel, XP on kills and quests, zone-aware heartbeats; the live schema upgrades in place from the first Realms release.
- Visible armour: helmets, chest pieces, gauntlets, legs and boots drawn on the character (leather, iron, steel, houndhide, Black Knight), also on other players.
- Music: a procedural theme for every place and every boss (title, Hearthfen, the forest, the castle, the Kingsroad, Harrenvale, Blackwood, the kennels, the Mire, the Keep, Cookie, Boe, Finlay, the finger rite, the ending), crossfaded, with combat layers that rise when foes close in.
- The chapter ends after the Black Keep with TO BE CONTINUED.
- Content: Harrenvale (walls, market cross shrine, smithy, armoury, tavern, church, Old Tower, Voss's hall, the Royal Fortress on its ridge), Millcross, bandits, the quarry and the causeway chain; Blackwood and its ruined lodge; the Royal Kennels (trap run, secret nook, cart-and-plates puzzle with a solo solution, the Kennelmaster, the bell gate); the Dark Mire and Drear on stilts; the Black Keep (winch, armoury, crypt, throne room, the broken ring). Seventeen Kingdom townsfolk with routes and lines, Drear's villagers.
- Thirteen new foes, from bandits to keep knights; the Hound Bell keeps hounds calm until you strike them.
- Boe: Elspeth's black cocker spaniel with the red collar, three phases (play, the collar, ear-wings). Finlay: guard and riposte, helm off, "Smell my fingers" with a circle under each player.
- Item modifiers (Keen, Heavy, Balanced, Sturdy, of the Fleet): sometimes on crafted gear, set by the enchanter.
- Server hardening: loot and gathering need you near; waking after a fall only at the bedroll, a known shrine or a dungeon's front door; no buy-craft-sell loops; old-save imports limited; no double soulbound crafts.

- Between quests the HUD no longer shows the old slice's "Walk the wheat · Harrenvale road, to Castellan Voss" (it pointed outside Harrenvale and never cleared). It now follows the quests: the next step of the main road, a quest giver to speak to with an arrow (through the doors between zones), or the level the next work needs and who gives it. The Green Gate's open line says to walk east to Harrenvale.
- Online play: one player key per phone (two screens could register a phone twice), realm calls give up after 20 s instead of spinning forever, and a tab left open across a deployment reloads once instead of hanging.

### Realms multiplayer (web)

- Create a world, get a six-letter code, share it; friends join with their own characters. Up to four players. Worlds and characters persist on the server (Supabase Postgres); leaving or closing a phone does not end the world.
- Player profile separate from world saves: characters (look, inventory, equipment, Ember, kills, deaths, time) belong to a device key and travel between worlds; world progress (day, clock, doors, Green Gate, Cookie, gathered nodes, dead enemies) belongs to the world.
- Server-authoritative functions for identity, membership, inventory changes, loot (once per enemy per respawn), crafting stations, caches, world flags, and Cookie's shared health pool with the three uniques granted exactly once per fighter.
- Live play over Supabase Realtime: smoothed remote players with their saved look, weapon and a quiet nameplate; shared enemies run by one client and mirrored on the others; one Cookie for everyone; revive downed friends; party list and world code in the HUD and pause menu; reconnect and runner hand-over.
- Title flow: Play → My Characters → Worlds (Play / Join World / Create World), Single Player kept as it was. Existing single player saves are copied once into the online profile.
- Local realm (`npm run realm`) running the same SQL in PGlite for development and two-browser tests.

### Realms hardening (review fixes)

- Inventory changes lock the character row; a take that cannot be fully paid raises, so parallel crafts, trades or bandages can no longer duplicate items.
- Old local saves import only early-game gear, from `slotN:` sources, at most three per device key.
- Cookie hits must come from the castle courtyard; Ember damage needs Ember and is throttled.
- Seats free up when a player leaves, is removed by the world's maker, or deletes their character; joining locks the world, so a fifth player cannot slip in. Makers can delete worlds; guests can leave them.
- Zone changes (overworld ↔ castle) are accepted only at a door.
- A phone waking up or reconnecting listens before it takes over the world, so it no longer rewinds enemies or resets Cookie.
- Cookie always falls on the world runner, even if the world flag arrives before the killing blow; slow motion, sounds, camera shake and combat music only play for players near the action.
- Single Player pauses behind menus again, the bedroll skips the night, and only one tab can open it at a time.
- Reward screen shows once per character (even if downed or in a menu when Cookie falls); interrupted gathers and revives no longer fire from a distance.
- Settings → Player key asks before replacing a key with characters on it and offers Switch back. A `?join=` link is used once.

### Web build (current playable milestone)

- `web/` is now a real game for phones: procedural world (Hearthfen, Giant Forest, Cookie's Castle, Kingsbridge, Green Gate, Kingdom vista), animated characters, villagers on routes, combat with telegraphs, Cookie in three phases, crafting at stations, barter, three save slots, character creator, touch controls, day and night, synthesised sound. Deployed to Vercel production.

### Fixed

- `Veyr.Sim` and `Veyr.Content` now compile under Unity 6's C# 9 / .NET Standard 2.1. They did not before.
- The world clock advanced once per actor per call; it now advances once per step for any number of players.
- Forged requests: gathering from anywhere, crafting at an imaginary bench, client-claimed flank, unknown ids crashing the sim, swinging while staggered, equipping materials.
- Saves now flush to disk and keep two previous generations; the old backup was a copy of the newest write.

### Added

- 20 Hz world step with an intent queue, movement-claim validation (speed budget, teleport, climb, gate blockers), and a sim event log.
- `Veyr.Net` contract, `Veyr.Server` embedded offline authority, `Veyr.Client.Core` (touch stick, look, dodge flick, prediction motor, orbit camera maths, frame stats, quality tiers, thermal step-down, safe area).
- Unity client and composition adapters, editor setup (player settings, URP tiers), generated Boot / Dev_Move / Forest_Blockout scenes, play-mode smoke tests. Not yet opened in Unity.
- Unity API declarations and per-assembly compile checks so CI type-checks the Unity code and enforces assembly boundaries.
- CI workflow, device checkpoint script (`Docs/device/PHASE3.md`), `ARCHITECTURE.md`.
- Repository audit and copies of the design, architecture, programme, art, and operating documents.
- `Veyr.Content` slice catalog and `Veyr.Sim` rules: clock, movement authority, inventory, crafting, gathering, combat, skills, bosses, grants, seals, saves, day clock, schedules, quests, death modes, Ember, building, settlements, dungeon seeds.
- Deeper sim: status and cleanse, enemy telegraph timing, dungeon trap and weight door, loot uniqueness, durability, armour sets, magic-school gates, corruption, net envelopes, dialogue, corpse records, content audit.
- 64 automated tests on .NET 8. Headless loop harness and `Veyr.Check`.
- Input action map and a slice prefab spec. Neither has been opened by Unity.
