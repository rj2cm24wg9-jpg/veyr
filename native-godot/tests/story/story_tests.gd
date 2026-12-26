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


## Puts the hero in front of somebody, wherever they have walked to.
func before(m: Main, id: String) -> void:
	var v: Villager = m.story.people[id]
	m.set_down(v.global_position + Vector3(0, 0.1, 1.6), PI)
	await frames(15)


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
	for i in 8: # he walks a round of his own
		if p.global_position.distance_to(penn.global_position) < 2.6:
			break
		await walk(m, penn.global_position, 2.2)
	same(prompt(m), "Speak to Old Penn", "prompt")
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
	check(m.hud._banner.visible, "and what it pays is told")
	for i in 12:
		if p.bag.count_of("mat_fibre") >= 4:
			break
		m.set_down(m.hud._mark.at + Vector3(0, 0.1, 1), PI)
		await frames(12)
		same(prompt(m), "Gather fibre", "at the mark")
		await tap(JOY_BUTTON_X)
		await frames(40)
	same([m.hud._mark.at, m.hud._card._shown.where], [penn.global_position, "Take it to Old Penn"], "then back to him")
	await before(m, "penn")
	same(prompt(m), "Give Old Penn the fibre", "prompt")
	await tap(JOY_BUTTON_X)
	await hear_out(m)
	same([p.bag.count_of("mat_fibre"), p.progress.xp, p.progress.crowns, p.progress.level()], [0, 140, 25, 2], "60 XP and 15 crowns, and level 2")
	check((m.hud._banner_rows.get_child(2) as Label).text.contains("Level 2"), "the banner says so")
	same(title(m), "Take a pick to the copper hill", "and the road is back")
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
	same(prompt(m), "Give Mara the copper", "prompt")
	await tap(JOY_BUTTON_X)
	await hear_out(m)
	same([p.bag.count_of("mat_copper"), p.progress.xp], [0, 250], "paid")
	same(p.bag.count_of("cons_bandage"), 4, "with two bandages")

	await before(m, "v3")
	await tap(JOY_BUTTON_X)
	same(await hear_out(m), 2, "Old Mabry has two things to say")
	same(title(m), "Find the first hearth stone", "step 1")
	await put(m, Vector2(-34, 58))
	await frames(15)
	same(title(m), "Look on the ruined shrine", "seen")
	await put(m, Vector2(22, 110))
	await frames(15)
	same([title(m), m.hud._mark.at], ["Speak to Old Mabry", (m.story.people.v3 as Villager).global_position], "seen, and back to him")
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
	await tap(JOY_BUTTON_A)
	same([m.hud.screen, title(m)], ["", "Bring Old Penn four fibre"], "Penn's, by D-pad and A")
	await tap(JOY_BUTTON_DPAD_LEFT)
	await tap(JOY_BUTTON_A)
	same(title(m), "Take a pick to the copper hill", "or the road")
	same(m.hud._mark.at, GameData.from_web(Hearthfen.DIG_AT.x, Hearthfen.DIG_AT.y) + Vector3(0, 5, 0), "and the mark goes with it")
	m.show_screen("board")
	var says := "\n".join(m.hud._list.get_children().filter(func(c: Node) -> bool: return c is Label).map(func(l: Label) -> String: return l.text))
	check(says.contains("Smoke and Bees   (taken)") and says.contains("Smoke on Stilts   (from level 3)"), "the board knows: " + says)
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
	same(title(m), "Take a pick to the copper hill", "played, the road is shown instead")
	check(m.hud._mark.at != null and m.story.notices().size() == 5, "with its mark, and the board can be read")
	await stop(m)


func test_nobody_walks_through_a_wall() -> void:
	var m := await start()
	var q := PhysicsShapeQueryParameters3D.new()
	var body := CapsuleShape3D.new()
	body.radius = 0.3
	body.height = 1.6
	q.shape = body
	var but: Array[RID] = [(m.player as VillageHero)._stands.get_rid()]
	for v: Villager in m.story.people.values():
		but.append(v.get_rid())
	q.exclude = but
	for v: Villager in m.story.people.values():
		var met: Array = []
		for i in v._stops.size():
			var a := GameData.from_web(v._stops[i].x, v._stops[i].z)
			var b := GameData.from_web(v._stops[(i + 1) % v._stops.size()].x, v._stops[(i + 1) % v._stops.size()].z)
			var n := ceili(a.distance_to(b) / 0.2)
			for k in n + 1:
				q.transform.origin = a.lerp(b, float(k) / n) + Vector3(0, 1, 0)
				if not m.get_world_3d().direct_space_state.intersect_shape(q, 1).is_empty():
					met.append(Vector2(-q.transform.origin.x, -q.transform.origin.z).snapped(Vector2(0.1, 0.1)))
		check(met.is_empty(), "%s walks into something at %s" % [v.id, str(met)])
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
	same((m.hud._banner_rows.get_child(0) as Label).text, "First notice done", "a level does not cover Tanic's pay")
	check((m.hud._banner_rows.get_child(2) as Label).text.begins_with("Level 2 reached. Next:"), "it is told with it")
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
	await stop(m)


func test_tanic_is_never_talked_over() -> void:
	var m := await start()
	m.set_down(m.world.tanic + Vector3(2, 0.1, 0), PI)
	(m.story.people.child1 as Villager).global_position = m.player.global_position + Vector3(0.8, 0, 0)
	await frames(5)
	same(prompt(m), "Speak to Tanic", "a child at your elbow does not take his place")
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
	await stop(m)


func test_they_look_up_and_talk() -> void:
	var m := await after_tanic()
	await before(m, "bramble")
	var body: Folk = m.story.people.bramble.body
	same(body.state, "Look", "somebody is here")
	await tap(JOY_BUTTON_X)
	await frames(5)
	same(body.state, "Talk", "speaking")
	await put(m, Vector2(0, 0))
	await frames(400)
	check(body.state in ["Idle", "Walk"], "and back to the day's work: " + body.state)
	await stop(m)
