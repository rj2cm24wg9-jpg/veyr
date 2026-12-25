extends Node
## Hearthfen's first loop, played from waking to Tanic's pay with controller events alone, and what surrounds it: saves
## from before it, a full pack, a death on the way, the ember, and beginning again.
##   godot --headless --fixed-fps 60 --path native-godot res://tests/loop/loop_tests.tscn
## Exit code 0 only when every check held.

var SAVES := "user://test_loop_%d" % OS.get_process_id()

var _checks := 0
var _failed: Array[String] = []
var _now := ""


func _ready() -> void:
	Main.saving = false
	Engine.max_fps = 0
	SaveGame.folder = SAVES
	Settings.file = SAVES + "_settings.json" # never the player's own, nor that of the tests beside this one
	Settings.reset("Screen")
	Settings.read()
	await get_tree().process_frame
	for m: Dictionary in get_script().get_script_method_list():
		if not str(m.name).begins_with("test_"):
			continue
		_now = m.name
		var bad := _failed.size()
		var had := _checks
		_clear_saves()
		await call(m.name)
		Main.saving = false
		Pad.release_all()
		if _checks == had:
			_failed.append(_now + ": checked nothing")
		print("%s %s (%d)" % ["ok  " if _failed.size() == bad else "FAIL", _now, _checks - had])
	_clear_saves()
	DirAccess.remove_absolute(SAVES)
	Settings.write()
	DirAccess.remove_absolute(Settings.file)
	for f in _failed:
		print("  ", f)
	print("RESULT %s: %d checks, %d failed" % ["PASS" if _failed.is_empty() else "FAIL", _checks, _failed.size()])
	get_tree().quit(0 if _failed.is_empty() else 1)


func check(ok: bool, what: String) -> void:
	_checks += 1
	if not ok:
		_failed.append("%s: %s" % [_now, what])


func same(got: Variant, want: Variant, what: String) -> void:
	check(got == want, "%s: got %s, want %s" % [what, got, want])


func frames(n: int) -> void:
	for i in n:
		await get_tree().physics_frame


func tap(button: JoyButton) -> void:
	for down: bool in [true, false]:
		var e := InputEventJoypadButton.new()
		e.button_index = button
		e.pressed = down
		Input.parse_input_event(e)
		await frames(3)


func axis(a: JoyAxis, value: float) -> void:
	var e := InputEventJoypadMotion.new()
	e.axis = a
	e.axis_value = value
	Input.parse_input_event(e)


func start() -> Main:
	var m := (load("res://scenes/main.tscn") as PackedScene).instantiate() as Main
	add_child(m)
	await frames(20)
	return m


func stop(m: Main) -> void:
	get_tree().paused = false
	m.queue_free()
	await frames(2)


func _clear_saves() -> void:
	var d := DirAccess.open(SAVES)
	if d:
		for f in d.get_files():
			d.remove(f)


## Pushes the left stick until the hero stands near a place, turning as a player would. False if it takes too long.
func walk(m: Main, to: Vector3, near := 1.9) -> bool:
	var p := m.player
	var ok := false
	axis(JOY_AXIS_LEFT_Y, -1.0)
	for i in 60 * 40:
		var way := (to - p.global_position) * Vector3(1, 0, 1)
		if way.length() < near:
			ok = true
			break
		# round whatever is in the way
		p.face(way.rotated(Vector3.UP, 0.9 if p.is_on_wall() else 0.0))
		await get_tree().physics_frame
	axis(JOY_AXIS_LEFT_Y, 0.0)
	await frames(12)
	return ok


func prompt(m: Main) -> String:
	return m.hud._prompt.text if m.hud._prompt_row.visible else ""


func title(m: Main) -> String:
	return str(m.hud._card._shown.get("title", ""))


func hear_out(m: Main) -> int:
	var n := 0
	while not m._lines.is_empty() and n < 12:
		n += 1
		await tap(JOY_BUTTON_X)
	return n


func test_the_loop_from_waking_to_the_pay() -> void:
	var m := await start()
	var p := m.player
	var gate := GameData.from_web(1, 31)
	same(p.bag.count_of("wpn_stone_knife"), 0, "nobody wakes with the knife the quest asks for")
	same([title(m), m.hud._mark.at], ["Read the noticeboard", m.world.board], "step 1, and the mark is over the board")
	check(m.hud._mark.visible, "the mark can be seen")

	check(await walk(m, m.world.board, 2.6), "walked to the board")
	same(prompt(m), "Read the noticeboard", "prompt")
	await tap(JOY_BUTTON_X)
	same(m.hud.screen, "board", "X opens it")
	check(get_tree().paused and prompt(m) == "", "and the game waits, with no prompt behind it")
	await tap(JOY_BUTTON_B)
	same([m.hud.screen, title(m), m.hud._mark.at], ["", "Speak to Tanic", m.world.tanic], "step 2")

	check(await walk(m, GameData.from_web(0.5, -4)) and await walk(m, GameData.from_web(-1.5, 8)) and await walk(m, m.world.tanic, 2.6), "walked to Tanic")
	same(prompt(m), "Speak to Tanic", "prompt")
	await tap(JOY_BUTTON_X)
	check(m.hud._who.text == "Tanic" and m.hud._line.text.begins_with("You're awake."), "he speaks: " + m.hud._line.text)
	same(prompt(m), "Go on", "X hears more")
	same(await hear_out(m), 3, "three lines")
	same([title(m), m.hud._mark.at != null], ["Gather flint", true], "step 3")

	check(await walk(m, GameData.from_web(0.5, 10)) and await walk(m, gate), "out by the north gate")
	var got := 0
	for i in 12:
		if m._stage() != "gather":
			break
		check(await walk(m, m.hud._mark.at), "walked to the mark")
		check(prompt(m).begins_with("Gather "), "prompt: " + prompt(m))
		await tap(JOY_BUTTON_X)
		await frames(30)
		got += 1
	same([got, p.bag.count_of("mat_flint"), p.bag.count_of("mat_wood") > 0], [3, 2, true], "two flint and a limb in three presses")
	same(title(m), "Make a Stone Knife", "step 4")
	same(p.hp, 100.0, "and nothing on the way there bites")

	await tap(JOY_BUTTON_DPAD_DOWN)
	same(m.hud.screen, "craft", "D-pad down opens crafting")
	var first := m.hud._list.get_child(0) as Button
	check(first.has_focus() and first.text.begins_with("Stone Knife   ready"), "the knife is first and lit: " + first.text)
	await tap(JOY_BUTTON_A)
	same([p.bag.count_of("wpn_stone_knife"), p.bag.count_of("mat_flint"), m.hud.screen], [1, 0, ""], "A makes it, and it is paid for")
	same(p.bag.equipped("main").get("id", ""), "wpn_stone_knife", "straight into an empty hand")
	same([title(m), m.hud._mark.at], ["Return to Tanic", m.world.tanic], "step 5")

	check(await walk(m, gate) and await walk(m, GameData.from_web(0.5, 14)) and await walk(m, m.world.tanic, 2.6), "walked back")
	same(prompt(m), "Show Tanic your knife", "prompt")
	same([p.progress.xp, p.progress.crowns], [0, 0], "nothing is paid before he has seen it")
	await tap(JOY_BUTTON_X)
	await hear_out(m)
	same([p.progress.xp, p.progress.crowns, p.progress.marks.has("ember")], [80, 10, true], "80 XP, 10 crowns and the ember")
	check(m.hud._banner.visible, "the pay is shown")
	same(title(m), "Take a pick to the copper hill", "and the road goes on")
	await tap(JOY_BUTTON_X)
	await hear_out(m)
	same([p.progress.xp, p.progress.crowns], [80, 10], "he pays once")
	await stop(m)


func test_the_board_is_not_a_gate() -> void:
	var m := await start()
	m.player.global_position = m.world.tanic + Vector3(2, 0.1, 0)
	await frames(5)
	await tap(JOY_BUTTON_X)
	# walking off in the middle agrees to nothing
	m.player.global_position = m.world.spawn + Vector3(0, 0.1, 0)
	await frames(5)
	check(m._lines.is_empty() and not m.player.progress.marks.has("talked"), "half a talk is no talk")
	m.player.global_position = m.world.tanic + Vector3(2, 0.1, 0)
	await frames(5)
	await tap(JOY_BUTTON_X)
	await hear_out(m)
	same(title(m), "Gather flint", "Tanic can be met first")
	await stop(m)


func test_a_full_pack_cannot_stop_the_knife() -> void:
	var m := await start()
	var p := m.player
	p.progress.mark("talked")
	p.bag.add("mat_copper", 99)
	same(p.bag.room_for("mat_flint"), 0, "the pack is full")
	for id: String in ["mat_flint", "mat_flint", "mat_wood"]:
		var n: GatherNode = m.world.nodes.filter(func(g: GatherNode) -> bool: return g.item == id and g.left > 0)[0]
		p.global_position = n.global_position + Vector3(0, 0.1, 1)
		await frames(40)
		await tap(JOY_BUTTON_X)
	same(m._stage(), "make", "what the knife needs still fits")
	var again: GatherNode = m.world.nodes[0]
	var had := again.left
	m._gather(again)
	same([p.bag.count_of("mat_flint"), again.left], [2, had], "but no more than that, and the ground keeps it")
	await stop(m)


func test_nodes_run_out_and_come_back() -> void:
	var n := GatherNode.make({"id": "flint_0", "item": "mat_flint", "max": 3.0, "x": 0.0, "z": 0.0})
	add_child(n)
	same([n.take(), n.take(), n.take(), n.take()], [true, true, true, false], "three pieces")
	check(not n._mesh.visible, "then it is gone")
	n._process(GatherNode.REGROW + 1.0)
	same([n.left, n._mesh.visible], [3, true], "and grows back")
	n.free()


func test_a_death_on_the_way_keeps_what_was_gathered() -> void:
	var m := await start()
	var p := m.player
	p.progress.mark("talked")
	p.bag.add("mat_flint", 1)
	p.global_position = m.world.nodes[0].global_position + Vector3(0, 0.1, 0)
	p.take_hit(500, p.global_position)
	await frames(5)
	same(prompt(m), "", "the dead gather nothing")
	await frames(200)
	check(p.hp > 0.0 and p.global_position.distance_to(m.world.spawn) < 1.0, "awake in Hearthfen")
	same([m._stage(), p.bag.count_of("mat_flint")], ["gather", 1], "where the loop was")
	await stop(m)


func test_the_ember_burns() -> void:
	var m := await start()
	var p := m.player
	check(not p.cast_ember() and m.hud._line.text.contains("Tanic"), "no ember before Tanic gives one")
	p.progress.finish_first_loop()
	p.mana = p.progress.max_mana()
	var goblin: SliceFoe = get_tree().get_nodes_in_group("foes").filter(func(f: SliceFoe) -> bool: return f.boss_id == "")[0]
	p.global_position = goblin.global_position + Vector3(0, 0.1, 8)
	p.face(Vector3.FORWARD)
	await frames(2)
	var was := goblin.hp
	var had := p.mana
	Pad.send("ember", true)
	Pad.send("ember", false)
	await frames(50)
	same(goblin.hp, was - EmberBolt.HURT, "it hits for 14")
	check(p.mana < had, "and costs breath")
	await stop(m)


func test_it_is_kept_and_begins_again() -> void:
	Main.saving = true
	var m := await start()
	var p := m.player
	p.progress.mark("read")
	p.progress.mark("talked")
	p.bag.add("mat_flint", 2)
	same(m.save(), OK, "saves")
	await stop(m)
	m = await start()
	p = m.player
	same([title(m), p.bag.count_of("mat_flint")], ["Gather wood", 2], "comes back at the same step")
	for f: SliceFoe in get_tree().get_nodes_in_group("foes"):
		if f.boss_id == "":
			f.take_hit(999, f.global_position)
	m.world.nodes[0].take()
	m._begin_again()
	await frames(3)
	same([title(m), p.bag.count_of("mat_flint"), p.bag.count_of("wpn_stone_knife")], ["Read the noticeboard", 0, 0], "a new journey is at the board")
	same([m.world.nodes[0].left, get_tree().get_nodes_in_group("foes").size()], [3, 4], "with the ground whole and every foe standing")
	await stop(m)


func test_older_journeys_are_not_sent_back() -> void:
	var p := Progress.new()
	p.from_data({"xp": 300, "crowns": 80, "flags": ["cookie"], "sb": []})
	check(p.marks.has("ember"), "Cookie is down: the first loop is behind them")
	p.from_data({"xp": 14, "crowns": 0, "flags": [], "sb": ["bell"]})
	check(p.marks.is_empty(), "a journey that has done nothing yet begins at the board")
	var bag := Inventory.new()
	bag.add("wpn_stone_knife")
	p.mark("talked")
	same(FirstLoop.card(p, bag).stage, "return", "and a knife already carried counts")
	p.from_data(p.to_data())
	same(p.marks, ["talked"] as Array[String], "kept as they are")


func test_nothing_said_over_tanic_loses_his_words() -> void:
	var m := await start()
	m.player.global_position = m.world.tanic + Vector3(2, 0.1, 0)
	await frames(5)
	await tap(JOY_BUTTON_X)
	var first := m.hud._line.text
	m._clock = float(GameData.story.firstToll) + 1.0
	await frames(10)
	same([m.hud._line.text, m.player.progress.beats.has("bell")], [first, false], "the bell waits for him")
	m.hud.say("The map is not in the native prototype yet.", 0.2)
	await frames(30)
	same([m.hud._line.text, m.hud._who.text], [first, "Tanic"], "and he comes back after anything else")
	await hear_out(m)
	await frames(5)
	check(m.player.progress.beats.has("bell"), "then it tolls")
	await stop(m)


func test_the_pay_stays_up_while_he_talks_on() -> void:
	var m := await start()
	var p := m.player
	p.progress.mark("talked")
	p.bag.add("wpn_stone_knife")
	p.global_position = m.world.tanic + Vector3(2, 0.1, 0)
	await frames(5)
	await tap(JOY_BUTTON_X)
	await hear_out(m)
	await tap(JOY_BUTTON_X)
	p.global_position = m.world.spawn + Vector3(0, 0.1, 0)
	await frames(5)
	check(m._lines.is_empty() and m.hud._banner.visible, "walking off leaves the pay up")
	m._begin_again()
	await frames(3)
	check(not m.hud._banner.visible, "beginning again takes it down")
	await stop(m)


func test_nothing_made_or_gathered_can_choke_the_pack() -> void:
	var m := await start()
	var p := m.player
	p.bag.add("mat_flint", Main.GATHER_MOST)
	p.bag.add("mat_wood", 3)
	var n: GatherNode = m.world.nodes.filter(func(g: GatherNode) -> bool: return g.item == "mat_flint")[0]
	m._gather(n)
	same([p.bag.count_of("mat_flint"), n.left], [Main.GATHER_MOST, n.most], "enough is enough")
	m._on_crafted(FirstLoop.recipe())
	m._on_crafted(FirstLoop.recipe())
	same([p.bag.count_of("wpn_stone_knife"), p.bag.count_of("mat_flint")], [1, Main.GATHER_MOST - 2], "one knife, and the second costs nothing")
	await stop(m)


func test_the_mark_and_the_pay_keep_clear_at_every_size() -> void:
	var m := await start()
	var p := m.player
	var was := [Settings.value("safe_area"), Settings.value("hud_scale")]
	p.progress.mark("talked")
	for safe: Variant in [0, 5, 10]:
		for text: Variant in [100, 140]:
			Settings.put("safe_area", safe)
			Settings.put("hud_scale", text)
			m.hud.finished("First notice done", FirstLoop.data().PAY, "Next: Take a pick to the copper hill")
			m._objective()
			for i in 5:
				await get_tree().process_frame
			var what := "safe %s, text %s: " % [safe, text]
			var card := m.hud._card.get_global_rect()
			var view := m.hud._mark.get_parent_area_size()
			# straight behind the camera, so it waits at the side
			m.hud._mark.at = p.camera.global_position + p.camera.global_basis.z * 40.0 - p.camera.global_basis.x * 10.0
			m.hud._mark.follow(p.camera, true)
			var mark := Rect2(m.hud._mark.position - Vector2(21, 18), Vector2(42, 56))
			check(mark.position.x >= m.hud._mark.margin and mark.end.x <= view.x - m.hud._mark.margin, what + "mark inside the safe area")
			check(not mark.intersects(card), what + "mark clear of the card")
			check(not m.hud._banner.get_global_rect().intersects(card), what + "pay clear of the card")
	Settings.put("safe_area", was[0])
	Settings.put("hud_scale", was[1])
	await stop(m)


func test_the_ember_stops_at_what_the_hero_leans_on() -> void:
	var m := await start()
	var p := m.player
	p.progress.finish_first_loop()
	p.mana = p.progress.max_mana()
	var goblin: SliceFoe = get_tree().get_nodes_in_group("foes").filter(func(f: SliceFoe) -> bool: return f.boss_id == "")[0]
	p.global_position = goblin.global_position + Vector3(0, 0.1, 5)
	p.face(Vector3.FORWARD)
	var wall := StaticBody3D.new()
	var shape := CollisionShape3D.new()
	shape.shape = BoxShape3D.new()
	(shape.shape as BoxShape3D).size = Vector3(4, 4, 0.2)
	wall.add_child(shape)
	m.add_child(wall)
	wall.global_position = p.global_position + Vector3(0, 1, -0.52)
	await frames(2)
	var was := goblin.hp
	check(p.cast_ember(), "thrown")
	await frames(50)
	same(goblin.hp, was, "the wall takes it")
	await stop(m)


## The deep is Main's other scene: what is made and said there goes through the same HUD.
func test_the_deep_can_craft_and_says_where_it_is() -> void:
	var m := (load("res://scenes/deep.tscn") as PackedScene).instantiate() as Main
	add_child(m)
	await frames(10)
	check(title(m).contains("m down"), "how deep: " + title(m))
	var p := m.player
	p.bag.take("wpn_stone_knife")
	p.bag.add("mat_flint", 2)
	p.bag.add("mat_wood", 1)
	await tap(JOY_BUTTON_DPAD_DOWN)
	same(m.hud.screen, "craft", "opens")
	await tap(JOY_BUTTON_A)
	same([p.bag.count_of("wpn_stone_knife"), m.hud.screen], [1, ""], "and makes")
	await stop(m)
