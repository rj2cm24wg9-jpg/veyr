extends "res://tests/play_tests.gd"
## Hearthfen's people and the five quests that can be walked here, by controller events where a player would press.
##   godot --headless --fixed-fps 60 --path native-godot res://tests/story/story_tests.tscn


## A journey just past Tanic's pay, with this much experience.
func after_tanic(xp := 80) -> Main:
	var m := await start()
	check(JourneyAid.past_tanic(), "Tanic has paid")
	await frames(3) # the pay comes with the step after his
	same(m.player.progress.xp, 80, "his 80")
	JourneyAid.learn(xp - m.player.progress.xp)
	await frames(12)
	m.hud.hush(true)
	return m


## Puts the hero in front of somebody, wherever they have walked to, and on another side when a neighbour stands nearer.
func before(m: Main, id: String) -> void:
	var v: Villager = m.story.people[id]
	_others_walk(m, id, false)
	for i in 6:
		m.set_down(v.global_position + Vector3(0, 0.1, 1.6 if i == 0 else 1.2).rotated(Vector3.UP, i * 2.1), PI)
		if i > 0:
			m.player.face((v.global_position - m.player.global_position) * Vector3(1, 0, 1))
		await frames(15)
		if prompt(m) == "Talk · " + GameData.npc(id).name:
			return


func put(m: Main, web: Vector2) -> void:
	m.set_down(m.story.places.ground(web) + Vector3(0, 0.3, 0), PI)
	await frames(30)


## How high the land is under somebody.
func _floor(m: Main, who: Node3D) -> float:
	return m.story.places.ground(Vector2(-who.global_position.x, -who.global_position.z)).y


func test_penn_from_asking_to_paying() -> void:
	var m := await after_tanic()
	var p: VillageHero = m.player
	var penn: Villager = m.story.people.penn
	check(penn._sign.visible, "a gold mark over whoever has work")
	check(await walk(m, GameData.from_web(3, -8)), "past the board")
	check(await meet(m, "penn"), "and up to him, on his round")
	same(prompt(m), "Talk · Old Penn", "prompt")
	await tap(JOY_BUTTON_X)
	same([m.hud._who.text, m.hud._line.text, prompt(m)], ["Old Penn", QuestBook.def("q_penn").offer[0], "I'll do it"], "he asks, and X agrees")
	var aside := p.global_position
	m.set_down(aside + Vector3(0, 0, 8), PI)
	await frames(5)
	check(p.progress.quests.is_empty(), "walking off is a no")
	m.set_down(aside, PI)
	await before(m, "penn")
	await tap(JOY_BUTTON_X)
	await tap(JOY_BUTTON_X)
	same([title(m), m.hud._card._shown.needs[0].n], ["Bring Old Penn four fibre", 4], "the card follows it")
	same(m.hud._line.text, "New quest: Bring Old Penn four fibre", "and so it is told")
	for i in 12:
		if p.bag.count_of("mat_fibre") >= 4:
			break
		m.set_down(m.hud._mark.at + Vector3(0, 0.1, 1), PI)
		await frames(12)
		same(prompt(m), "Gather Fibre", "at the mark")
		await tap(JOY_BUTTON_X)
		await frames(40)
	check(penn.global_position.distance_to(m.hud._mark.at) < 0.1, "the mark goes with him as he walks")
	same(m.hud._card._shown.where.get_slice("\n", 0), "Take it to Old Penn", "then back to him")
	await before(m, "penn")
	same(prompt(m), "Talk · Old Penn", "prompt")
	await tap(JOY_BUTTON_X)
	same([m.hud._line.text, p.progress.xp], ["You hand over 4 Fibre.", 80], "handed over, and then it is paid")
	await tap(JOY_BUTTON_X)
	same([m.hud._line.text, m.hud._banner.visible], [QuestBook.def("q_penn").thanks[0], true], "his thanks, with the pay above them")
	await hear_out(m)
	same(_banner(m).slice(0, 2), ["Smoke and Bees", "Quest complete · 60 XP · 15 crowns"], "as the live game writes it")
	same([p.bag.count_of("mat_fibre"), p.progress.xp, p.progress.crowns, p.progress.level()], [0, 140, 25, 2], "60 XP and 15 crowns, and level 2")
	same(_banner(m)[2], "Level 2 · Health 109 · Stamina 103", "the banner says so")
	same(title(m), "Carry a stone pick to the copper rock by the creek", "and the road is back")
	await tap(JOY_BUTTON_X)
	await hear_out(m)
	same(p.progress.xp, 140, "paid once")
	await stop(m)


func test_mara_mabry_and_bramble_ask_from_level_two() -> void:
	var m := await after_tanic()
	var p: VillageHero = m.player
	for id: String in ["mara", "v3", "bramble"]:
		await before(m, id)
		await tap(JOY_BUTTON_X)
		same(prompt(m), "Done", id + " only talks at level 1")
		await tap(JOY_BUTTON_X)
	JourneyAid.learn(60)
	await frames(15)
	await before(m, "mara")
	await tap(JOY_BUTTON_X)
	await hear_out(m)
	same([p.progress.follow, m.hud._mark.at != null], ["q_mara", true], "Mara's copper")
	JourneyAid.give("mat_copper", 4)
	await frames(3)
	await before(m, "mara")
	same(prompt(m), "Talk · Mara", "prompt")
	await tap(JOY_BUTTON_X)
	await hear_out(m)
	same([p.bag.count_of("mat_copper"), p.progress.xp], [0, 250], "paid")
	same(p.bag.count_of("cons_bandage"), 4, "with two bandages")
	check(_banner(m)[1].ends_with(" · 2 Bandage"), "the banner names them: " + _banner(m)[1])

	await before(m, "v3")
	await tap(JOY_BUTTON_X)
	same(await hear_out(m), 2, "Old Mabry has two things to say")
	same(title(m), "Find the first hearth stone", "step 1")
	await put(m, Vector2(-34, 58))
	await frames(15)
	same(title(m), "Look on the ruined shrine", "seen")
	await put(m, Vector2(22, 110))
	await frames(15)
	same(title(m), "Speak to Old Mabry", "seen")
	check((m.story.people.v3 as Villager).global_position.distance_to(m.hud._mark.at) < 0.1, "and back to Mabry")
	await before(m, "v3")
	await tap(JOY_BUTTON_X)
	await hear_out(m)
	check(QuestBook.done(p.progress, "q_first_hearth"), "done")
	same(p.progress.owed, {"cons_bandage": 1} as Dictionary, "a fifth bandage is more than anyone may carry, so it is kept")
	p.hp = 40.0
	check(JourneyAid.take("cons_bandage"), "one used")
	await frames(15)
	same([p.bag.count_of("cons_bandage"), p.progress.owed.size()], [4, 0], "and handed over when there is room")
	await stop(m)


func test_the_bridge_is_walked_not_only_marked() -> void:
	var m := await after_tanic(140)
	var p: VillageHero = m.player
	await before(m, "bramble")
	await tap(JOY_BUTTON_X)
	await hear_out(m)
	same(title(m), "Inspect the timber patch", "asked")
	await put(m, Vector2(68, 0))
	check(await walk(m, GameData.from_web(82, 0), 1.5), "up the ramp and onto the timber")
	check(absf(p.global_position.y - 3.77) < 0.1, "standing on its deck, over the river: %.2f" % p.global_position.y)
	await frames(15)
	same(title(m), "Tell Captain Bramble about the bridge", "seen")
	check(await walk(m, GameData.from_web(62, 0), 2.0) and absf(p.global_position.y - m.world.ground(Vector2(62, 0)).y) < 0.3, "and off again: %.2f" % p.global_position.y)
	await before(m, "bramble")
	await tap(JOY_BUTTON_X)
	await hear_out(m)
	check(QuestBook.done(p.progress, "q_bridge_timber"), "told")
	await stop(m)


func beat(m: Main, f: Foe) -> void:
	Foes.engage(f)
	f.take(Blow.of(999, m.player.global_position))


func test_edda_and_the_camp_on_stilts() -> void:
	var m := await after_tanic(260)
	var p: VillageHero = m.player
	Game.at_once("felled", {"kind": "goblin"})
	await before(m, "v2")
	await tap(JOY_BUTTON_X)
	await hear_out(m)
	same(title(m), "Find the goblin stilt camp", "asked")
	await put(m, Vector2(-20, 24))
	same(m.story.camp.map(func(f: Foe) -> String: return f.kind), ["goblin", "goblin", "goblin", "redcap"], "the web's four there, seen from afar")
	await frames(120)
	for f in m.story.camp:
		check(absf(f.global_position.y - _floor(m, f)) < 0.6, "none fell through land that is not there yet: %.2f over it" % (f.global_position.y - _floor(m, f)))
	p.hp = 1.0e6
	await put(m, Vector2(-42, 90))
	await frames(15)
	same([title(m), m.hud._card._shown.needs[0].have], ["Drive off two goblins", 0], "found; those beaten before do not count")
	for f: Foe in m.story.camp.slice(0, 2):
		var floor_ := _floor(m, f)
		check(absf(f.global_position.y - floor_) < 0.6, "on the ground: %s, %.2f" % [f.global_position, floor_])
		beat(m, f)
	await frames(15)
	same(title(m), "Report back to Edda", "driven off")
	await before(m, "v2")
	await tap(JOY_BUTTON_X)
	await hear_out(m)
	check(QuestBook.done(p.progress, "q_stilt_camp"), "done")
	await stop(m)


func test_the_journal_chooses_what_to_follow() -> void:
	var m := await after_tanic(140)
	var p: VillageHero = m.player
	check(QuestBook.take_up(p.progress, "q_penn") and QuestBook.take_up(p.progress, "q_mara"), "two at once")
	same(title(m), "Bring Mara four copper", "the last one taken")
	await tap(JOY_BUTTON_DPAD_LEFT)
	same([m.hud.screen, MenuFocus.buttons(m.hud._list).size()], ["journal", 3], "the road and both")
	await tap(JOY_BUTTON_DPAD_DOWN)
	await tap(JOY_BUTTON_DPAD_DOWN) # Mara stands before Penn on the live noticeboard
	await tap(JOY_BUTTON_A)
	same([m.hud.screen, title(m)], ["", "Bring Old Penn four fibre"], "Penn's, by D-pad and A")
	await tap(JOY_BUTTON_DPAD_LEFT)
	await tap(JOY_BUTTON_A)
	same(title(m), "Carry a stone pick to the copper rock by the creek", "or the road")
	same(m.hud._mark.at, m.story.places.ground(m.second_bell.copper), "and the mark goes with it")
	m.show_screen("board")
	var says := "\n".join(m.hud._list.get_children().filter(func(c: Node) -> bool: return c is Label).map(func(l: Label) -> String: return l.text))
	check(says.contains("Smoke and Bees   (taken)") and not says.contains("Smoke on Stilts"), "the live board's list, and no more: " + says)
	await stop(m)


func test_quests_are_kept_and_begin_again() -> void:
	Main.saving = true
	var m := await after_tanic(140)
	var p: VillageHero = m.player
	QuestBook.take_up(p.progress, "q_mara")
	JourneyAid.give("mat_copper", 2)
	Game.at_once("felled", {"kind": "goblin"})
	same(m.save(), OK, "saves")
	await stop(m)
	m = await start()
	p = m.player
	same([title(m), m.hud._card._shown.needs[0].have], ["Bring Mara four copper", 2], "the same quest, as far along")
	check(p.progress.quests.q_mara.s is int and p.progress.kills.goblin == 1, "whole numbers, not JSON's")
	check(not m.hud._banner.visible, "loading at level 2 is not reaching it")
	m._begin_again()
	await frames(15)
	same([p.progress.quests.size(), p.progress.kills.size(), title(m)], [0, 0, "Read the noticeboard"], "a new journey has none of it")
	await stop(m)


func test_a_save_from_elsewhere_does_no_harm() -> void:
	var p := Progress.new()
	p.from_data({"xp": 10, "quests": {"q_penn": "nonsense", "q_from_later": {"s": 2.0, "b": 0.0, "done": false}}, "kills": {"goblin": "two"}, "owed": [], "follow": "q_from_later"})
	same([p.quests.keys(), p.kills, p.owed], [["q_from_later"], {}, {}], "what cannot be read is left out, what is unknown is kept")
	same(QuestBook.card(p, Inventory.new(), ""), {}, "following nothing")
	same(QuestBook.card(p, Inventory.new(), p.follow), {}, "nor something this build does not know")
	p.from_data({"quests": {"q_penn": {"s": 5, "b": 0, "done": false}}, "follow": "q_penn"})
	var bag := Inventory.new()
	bag.add("mat_fibre", 4)
	same([QuestBook.card(p, bag, p.follow).title, QuestBook.pass_step(p, bag, "q_penn", Vector2.ZERO, "penn")], ["Bring Old Penn four fibre", "done"], "a step too far can still be finished")
	p.from_data({"xp": 10, "marks": ["read"]})
	same([p.quests, p.follow], [{}, ""], "a save from before quests")
	var m := await after_tanic()
	JourneyAid.remember("quests", {"q_from_later": {"s": 2, "b": 0, "done": false}, "q_mara": {"s": -4, "b": 0, "done": false}})
	m.story.follow("q_from_later")
	await frames(40)
	same(title(m), "Carry a stone pick to the copper rock by the creek", "played, the road is shown instead")
	check(m.hud._mark.at != null and m.story.notices().map(func(n: Dictionary) -> String: return n.id) == ["q_mara", "q_penn", "q_bridge_timber"], "with its mark, and the board can be read")
	await stop(m)


## Everybody gets to all of their live stops on their own feet, stands in nothing on the way, and looks where they go.
func test_everybody_gets_round_the_village() -> void:
	var m := await start()
	var q := PhysicsShapeQueryParameters3D.new()
	var girth := CapsuleShape3D.new()
	girth.radius = Villager.GIRTH - 0.03
	girth.height = 1.3
	q.shape = girth
	q.collision_mask = 1
	var eyes := Node3D.new() # of somebody who looks on, and is never in the way
	m.add_child(eyes)
	for v: Villager in m.story.people.values():
		same(v._stops, GameData.npc(v.id).stops, v.id + " has the live game's own stops")
		v.hero = eyes
		var been := {}
		var inside := []
		var steps := 0
		var held := 0
		var askew := 0
		var longest := 0
		while been.size() < v._stops.size() and steps < 9000:
			var stop := v._to
			var at := v.global_position
			eyes.global_position = at + Vector3(0, 0, 20)
			v._wait = 0.0
			v._physics_process(1.0 / 60.0)
			steps += 1
			var went := v.global_position - at
			if v._to != stop or v._stops.size() == 1: # the miner's wife stays where she is
				var off := (GameData.from_web(v._stops[stop].x, v._stops[stop].z) - at).length()
				check(off < Villager.BESIDE, "%s is at stop %d, not %.1f m from it" % [v.id, stop, off])
				been[stop] = true
			elif went.length() < 0.004:
				held += 1
			askew = askew + 1 if went.length() > 0.004 and absf(angle_difference(v.rotation.y, atan2(-went.x, -went.z))) > 0.5 else 0
			longest = maxi(longest, askew)
			q.transform.origin = v.global_position + Vector3(0, 1, 0)
			if not m.get_world_3d().direct_space_state.intersect_shape(q, 1).is_empty():
				inside.append(Vector2(-v.global_position.x, -v.global_position.z).snapped(Vector2(0.1, 0.1)))
		same([been.size(), inside.slice(0, 5)], [v._stops.size(), []], "%s has been to every stop, through nothing" % v.id)
		check(held < 30 and longest < 40, "%s does not walk on the spot (%d steps), nor sideways for longer than a turn takes (%d)" % [v.id, held, longest])
	await stop(m)


func test_nobody_blocks_a_gate() -> void:
	var m := await start()
	var sera: Villager = m.story.people.sera
	sera.global_position = GameData.from_web(1, 31)
	sera.set_physics_process(false)
	m.set_down(GameData.from_web(1, 35) + Vector3(0, 0.1, 0), m.player.yaw)
	check(await walk(m, GameData.from_web(1, 26), 1.0), "through the north gate, with Sera standing in it")
	await stop(m)


func test_a_quest_taken_before_tanic_is_followed() -> void:
	var m := await start()
	var p: VillageHero = m.player
	p.progress.mark("read")
	p.progress.mark("talked")
	QuestBook.take_up(p.progress, "q_penn")
	await frames(3)
	same([title(m), m.hud._mark.at], ["Bring Old Penn four fibre", m.nearest("mat_fibre")], "the card and the mark follow Penn")
	m.story.follow("")
	await frames(3)
	same(title(m), "Gather flint", "or Tanic, when the journal says the road")
	JourneyAid.give("mat_fibre", 4)
	await before(m, "penn")
	m.story._after("q_penn", QuestBook.pass_step(p.progress, p.bag, "q_penn", Vector2.ZERO, "penn"))
	JourneyAid.give("wpn_stone_knife")
	m._first_loop_done()
	await frames(40)
	same(_banner(m)[0], "First notice done", "a level does not cover Tanic's pay")
	check(_banner(m)[2].begins_with("Level 2 · Health 109 · Stamina 103. Next:"), "it is told with it: " + _banner(m)[2])
	await stop(m)


func test_the_board_shows_its_button() -> void:
	var m := await start()
	for tanic: bool in [false, true]:
		if tanic:
			JourneyAid.past_tanic()
			JourneyAid.learn(220)
		m.show_screen("board")
		await frames(6)
		var row := MenuFocus.buttons(m.hud._list)[0]
		check(row.has_focus() and m.hud._scroll.get_global_rect().grow(1).encloses(row.get_global_rect()), "lit and in sight, %s Tanic" % ("after" if tanic else "before"))
		m.show_screen("")
		await frames(3)
	await stop(m)


func test_a_pack_full_of_stone_does_not_end_a_quest() -> void:
	var m := await after_tanic(140)
	var p: VillageHero = m.player
	JourneyAid.wear("wpn_stone_pick")
	check(p.holding_pick(), "pick in hand")
	JourneyAid.give("mat_stone", 40)
	QuestBook.take_up(p.progress, "q_penn")
	QuestBook.take_up(p.progress, "q_mara")
	var flax: GatherNode = m.world.nodes.filter(func(n: GatherNode) -> bool: return n.item == "mat_fibre")[0]
	m.set_down(flax.global_position + Vector3(0, 0.1, 1), PI)
	m._gather(flax)
	await frames(40)
	same(p.bag.count_of("mat_fibre"), 1, "fibre is still picked up")
	# dig at the copper there is, wherever it lies in this hill
	m.set_down(GameData.from_web(Hearthfen.DIG_AT.x, Hearthfen.DIG_AT.y) + Vector3(14, 0.1, 0), -PI / 2)
	var f := p.site.field
	for i in 60:
		if p.bag.count_of("mat_copper") >= 4:
			break
		var at: Variant = _copper(f, i)
		if at == null:
			break
		for blow in 8:
			p.mine_at(p.site.to_global(at), Vector3.ZERO)
			JourneyAid.later(Player.SWING_TIME)
	check(p.bag.count_of("mat_copper") >= 4, "and copper: %d" % p.bag.count_of("mat_copper"))
	check(p.bag.count_of("mat_stone") == 40, "but no more stone")
	await stop(m)


## Somewhere with copper in it, a different place each time.
func _copper(f: DigField, nth: int) -> Variant:
	var r := RandomNumberGenerator.new()
	r.seed = nth
	for i in 4000:
		var at := Vector3(r.randf_range(2, 30), r.randf_range(4, 18), r.randf_range(2, 30))
		if f.material_near(at) == DigField.COPPER and f.at(Vector3i(at / DigField.CELL)) > 0:
			return at
	return null


func test_the_camp_can_always_be_finished() -> void:
	Main.saving = true
	var m := await after_tanic(260)
	var p: VillageHero = m.player
	await put(m, Vector2(-20, 24))
	beat(m, m.story.camp[0])
	await frames(15)
	QuestBook.take_up(p.progress, "q_stilt_camp")
	same(m.story.camp.size(), 3, "one beaten before Edda asked")
	Foes.by_key("g1")._again = 0.0 # its two and a half minutes are over
	await frames(60)
	same(m.story.camp.size(), 4, "is back")
	# from outside, where the camp does not yet count as found
	await put(m, Vector2(-42, 78))
	same(title(m), "Find the goblin stilt camp", "not found yet")
	beat(m, m.story.camp[0])
	await frames(15)
	same([title(m), m.hud._card._shown.needs[0].have], ["Drive off two goblins", 1], "fighting it is finding it, and counts")
	p.hp = 1.0e6
	await put(m, Vector2(-42, 90))
	same(m.save(), OK, "saved in the camp")
	await stop(m)
	m = await start()
	m.player.hp = 1.0e6
	await frames(90)
	same([m.story.camp.size(), title(m)], [4, "Drive off two goblins"], "and loaded there, with goblins")
	check(m.story.camp.all(func(f: Foe) -> bool: return absf(f.global_position.y - _floor(m, f)) < 0.6), "who stand on the ground")
	await stop(m)


func test_the_boss_pay_waits_for_room() -> void:
	var m := await after_tanic()
	var p: VillageHero = m.player
	JourneyAid.fill()
	same(p.bag.stacks.size(), Inventory.SLOTS, "no place left")
	m.boss.take_hit(999999, p.global_position)
	await frames(5)
	check(p.progress.flags.has("cookie") and p.progress.owed.has("key_cookie_core"), "nothing Cookie leaves is lost: %s" % p.progress.owed)
	check(JourneyAid.take("wpn_iron_mace", Inventory.SLOTS - 10), "and then there is room")
	await frames(15)
	same([p.bag.count_of("key_cookie_core"), p.progress.owed], [1, {}], "it is handed over")
	await before(m, "sera")
	await tap(JOY_BUTTON_X)
	check(m.hud._line.text.begins_with("You learned the tell."), "and Sera has heard: " + m.hud._line.text)
	same(await hear_out(m), 3, "the news, then both her lines")
	await tap(JOY_BUTTON_X)
	check(not m.hud._line.text.begins_with("You learned the tell."), "the news is told once")
	await stop(m)


func test_they_talk_as_in_the_live_game() -> void:
	var m := await after_tanic(140)
	var p: VillageHero = m.player
	var all: Array = GameData.table("npc_reactions").content.MORE_LINES.villager
	var said: Array = []
	for i in all.size() * 2:
		var line: Array = m.story._small_talk("v1")
		check(line.size() == 1 and (said.is_empty() or line[0] != said[-1]), "Harl says one thing, never twice running")
		said.append(line[0])
	for half: Array in [said.slice(0, all.size()), said.slice(all.size())]:
		half.sort()
		var sorted := all.duplicate()
		sorted.sort()
		same(half, sorted, "everything once before anything again")
	QuestBook.take_up(p.progress, "q_mara")
	JourneyAid.give("mat_copper", 1)
	await before(m, "mara")
	await tap(JOY_BUTTON_X)
	same(m.hud._line.text, "Bring Mara four copper. You have 1 of 4.", "asked before there is enough")
	await hear_out(m)
	JourneyAid.give("mat_copper", 3)
	await frames(15)
	await before(m, "mara")
	await tap(JOY_BUTTON_X)
	same(m.hud._line.text, "You hand over 4 Copper.", "and what is handed over is told")
	same(await hear_out(m), 1 + QuestBook.def("q_mara").thanks.size(), "then her thanks")
	await stop(m)


func test_everybody_of_the_live_village_is_here() -> void:
	var m := await start()
	for id: String in ["tanic", "mara", "penn", "bramble", "sera", "corrin", "v1", "v2", "v3", "child1", "child2"]:
		var stops: Array = (m.story.people[id] as Villager)._stops
		for theirs: Dictionary in GameData.npc(id).stops:
			var near := INF
			for s: Dictionary in stops:
				near = minf(near, Vector2(s.x, s.z).distance_to(Vector2(theirs.x, theirs.z)))
			check(near < 0.75, "%s still stops at %s, %s" % [id, theirs.x, theirs.z])
	await stop(m)


## The live game's rule (Game.ts, nearestInteract): distance, and 0.6 m more for each radian the hero is turned away.
func test_x_goes_to_whoever_the_hero_looks_at() -> void:
	var m := await start()
	var tanic: Villager = m.story.people.tanic
	var child: Villager = m.story.people.child1
	for v: Villager in m.story.people.values():
		v._wait = INF
	m.set_down(m.world.tanic + Vector3(1.9, 0.1, 0), m.player.yaw)
	child._put(m.player.global_position + Vector3(1.0, -0.1, 0))
	child.set_physics_process(false)
	for first: bool in [false, true]:
		m.player.set_first_person(first)
		for who: Villager in [tanic, child]:
			var way := who.global_position - m.player.global_position
			m.player.face(way)
			m.player.body.rotation.y = atan2(-way.x, -way.z)
			await frames(3)
			same(prompt(m), "Talk · " + GameData.npc(who.id).name, "looked at, %s" % ("through their own eyes" if first else "from behind"))
	await stop(m)


func test_the_first_hearth_can_be_read() -> void:
	var m := await after_tanic(200)
	var p: VillageHero = m.player
	QuestBook.take_up(p.progress, "q_first_hearth")
	await put(m, Vector2(-33.0, 63.7))
	same(QuestBook.step(p.progress, "q_first_hearth").text, "Look on the ruined shrine", "found")
	same(prompt(m), "Read the rune stone", "prompt")
	check(m.story.places._rune.visible, "with a light in it")
	await tap(JOY_BUTTON_X)
	check(m.hud._line.text.begins_with("\"Here the first hearth was lit, and the fen named for it."), "what they carved: " + m.hud._line.text)
	await frames(3)
	check(prompt(m) == "" and not m.story.places._rune.visible, "read once, and the light is out")
	Main.saving = true
	Game.keeps = true
	same(m.save(), OK, "kept")
	await stop(m)
	m = await start()
	Main.saving = false
	check(not m.story.places._rune.visible, "and so it stays")
	await stop(m)


func test_everybody_has_a_body_with_feet_on_the_ground() -> void:
	var m := await after_tanic()
	for id: String in m.story.people:
		var body: Folk = m.story.people[id].body
		var low := {}
		for clip: String in ["Idle", "Look", "Talk", "Walk"]:
			check(body._clips.has_animation(clip), "%s can %s" % [id, clip])
			body._clips.play(clip, 0.0)
			low[clip] = INF
			for i in 6:
				body._clips.seek(body._clips.current_animation_length * i / 6.0, true)
				for side: String in ["l", "r"]:
					low[clip] = minf(low[clip], body._bones.get_bone_global_pose(body._bones.find_bone("foot." + side)).origin.y)
		check(absf(low.Look - low.Idle) < 0.03 and absf(low.Talk - low.Idle) < 0.03, "%s does not float: %s" % [id, low])
		# the toes reach further ahead of the ankles than the heels behind them, and ahead is where the villager looks
		var ankle := body._bones.get_bone_global_rest(body._bones.find_bone("foot.l")).origin.z
		var foot := {"toe": 0.0, "heel": 0.0}
		for n: MeshInstance3D in body.find_children("*", "MeshInstance3D", true, false):
			for at: Vector3 in n.mesh.surface_get_arrays(0)[Mesh.ARRAY_VERTEX]:
				if at.y < 0.06:
					foot.toe = maxf(foot.toe, at.z - ankle)
					foot.heel = maxf(foot.heel, ankle - at.z)
		var ahead: Vector3 = (m.story.people[id].global_basis.inverse() * body._bones.global_basis * Vector3.BACK).normalized()
		check(foot.toe > foot.heel + 0.03 and ahead.z < -0.9, "%s looks ahead: %s, %s" % [id, foot, ahead])
	await stop(m)


## The live game's own rules of walking and talking (web/src/game/play/npcs.ts, npc-movement.ts, engine/gait.ts).
func test_they_walk_and_talk_as_in_the_live_game() -> void:
	var m := await after_tanic()
	var far := GameData.from_web(0, -30)
	m.set_down(far, m.player.yaw)
	for row: Array in [["tanic", 1.1, "Walk"], ["mara", 1.35, "Walk"], ["penn", 0.9, "Walk"], ["v3", 0.7, "Walk"], ["child1", 2.6, "Run"], ["child2", 2.4, "Run"], ["v1", 3.2, "Run"]]:
		var v: Villager = m.story.people[row[0]]
		v._put(GameData.from_web(v._stops[0].x, v._stops[0].z))
		v._set_out(1) # Harl's is more than 14 m off: a run
		await frames(2)
		var gone := 0.0
		for i in 30:
			var was := v.global_position
			await frames(1)
			gone += v.global_position.distance_to(was)
		var pace := gone / 0.5
		check(absf(pace - row[1]) < 0.02 and v.body.state == row[2], "%s goes at %.2f m/s: %s, want %s" % [row[0], pace, v.body.state, row])

	var corrin: Villager = m.story.people.corrin
	corrin._put(GameData.from_web(corrin._stops[0].x, corrin._stops[0].z))
	corrin._set_out(0)
	corrin._wait = 60.0
	await frames(60)
	same(corrin.body.state, "Look", "Corrin stands in his own way")
	check(absf(angle_difference(corrin.rotation.y, corrin._stops[0].face)) < 0.02, "and looks where he looks there")
	await before(m, "corrin")
	await frames(40)
	check(_faces(corrin, m.player), "he turns to whoever comes near")
	await tap(JOY_BUTTON_X)
	corrin._wait = 0.0
	corrin._set_out(1)
	var stood := corrin.global_position
	m.set_down(corrin.global_position + Vector3(1.6, 0.1, 0), m.player.yaw)
	await frames(60)
	check(corrin.body.state == "Talk" and corrin.global_position == stood and _faces(corrin, m.player), "spoken with, he stands, turns with you and talks")
	await hear_out(m)
	same(m.hud.screen, "shop", "his counter opens after his words")
	await tap(JOY_BUTTON_B)
	await frames(45)
	check(corrin.body.state in ["Look", "Walk"], "and goes on with his day: " + corrin.body.state)
	await stop(m)


func test_tanic_walks_his_lane() -> void:
	var m := await start()
	var tanic: Villager = m.story.people.tanic
	m.player.progress.mark("read")
	m.set_down(m.world.spawn + Vector3(0, 0.1, 0), m.player.yaw)
	tanic._set_out(1)
	await frames(90)
	check(tanic.global_position.distance_to(GameData.from_web(-6.2, 9.5)) > 1.0, "he walks")
	check(m.world.tanic.distance_to(tanic.global_position) < 0.1 and m.world.tanic.distance_to(m.hud._mark.at) < 0.1, "and the mark walks with him")
	m.set_down(tanic.global_position + Vector3(1.8, 0.1, 0), m.player.yaw)
	await frames(5)
	await tap(JOY_BUTTON_X)
	check(m.hud._who.text == "Tanic" and tanic.talk > 0.0, "wherever he is, he can be spoken with")
	await stop(m)


func test_a_new_level_makes_whole() -> void:
	var m := await after_tanic()
	var p: VillageHero = m.player
	p.hp = 12.0
	p.stamina = 5.0
	p.mana = 3.0
	JourneyAid.learn(60)
	await frames(15)
	same([p.progress.level(), p.hp, int(p.mana) < p.progress.max_mana()], [2, 109.0, true], "health is full again, and breath is not")
	check(p.stamina >= 100.0, "stamina too: %s" % p.stamina)
	same(_banner(m).slice(0, 2), ["Level 2", "Health 109 · Stamina 103"], "told as the live game tells it")
	await stop(m)


func _faces(v: Villager, who: Node3D) -> bool:
	var to := (who.global_position - v.global_position) * Vector3(1, 0, 1)
	return absf(angle_difference(v.rotation.y, atan2(-to.x, -to.z))) < 0.1


## What the banner says, line by line.
func _banner(m: Main) -> Array:
	return m.hud._banner_rows.get_children().map(func(l: Label) -> String: return l.text) if m.hud._banner.visible else ["", "", ""]
