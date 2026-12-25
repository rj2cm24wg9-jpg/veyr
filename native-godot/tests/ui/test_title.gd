extends Suite
## The front of the game, from the first page to standing in Hearthfen, with a controller.

var stage: Node


func _title() -> TitleScene:
	stage = Node.new()
	add_child(stage)
	Passage.stage = stage
	var t := (load("res://scenes/title.tscn") as PackedScene).instantiate() as TitleScene
	stage.add_child(t)
	await frames(4)
	return t


func _held() -> Button:
	return get_viewport().gui_get_focus_owner() as Button


## Waits for the loading screen to put the world on the stage.
func _arrive() -> Main:
	for i in 1200:
		await get_tree().process_frame
		if not Passage.going:
			break
	await frames(5)
	for c in stage.get_children():
		if c is Main:
			return c
	return null


func _clear() -> void:
	get_tree().paused = false
	stage.queue_free()
	Passage.stage = null
	Main.saving = false
	Main.slot = 1
	Main.newcomer = {}
	await frames(3)


func _choose(menus: Menus, text: String) -> void:
	for i in 14:
		if _held() and _held().text.begins_with(text):
			break
		await tap(JOY_BUTTON_DPAD_UP, 1)
	for i in 14:
		if _held() and _held().text.begins_with(text):
			break
		await tap(JOY_BUTTON_DPAD_DOWN, 1)
	check(_held() != null and _held().text.begins_with(text), "%s can be reached on %s (at %s)" % [text, menus.screen, _held().text if _held() else "nothing"])
	await tap(JOY_BUTTON_A)


func test_new_journey_by_controller() -> void:
	Main.saving = true
	var t := await _title()
	same(_held().text, "New journey", "with nothing saved, a new journey comes first")
	await tap(JOY_BUTTON_B)
	same(t.menus.screen, "title", "B does not leave the game")
	await tap(JOY_BUTTON_A)
	same(t.menus.screen, "create", "the character page")
	await _choose(t.menus, "Begin")
	same(t.menus.screen, "create", "nobody begins without a name")
	await _choose(t.menus, "Name")
	same(_held().text, "Q", "the keyboard is up")
	await tap(JOY_BUTTON_A)
	await tap(JOY_BUTTON_DPAD_RIGHT)
	await tap(JOY_BUTTON_A)
	await tap(JOY_BUTTON_Y)
	await tap(JOY_BUTTON_A)
	await tap(JOY_BUTTON_X)
	await tap(JOY_BUTTON_START)
	var page: Object = t.menus._screens.create
	same(page.name_, "Qw", "letters, a space, one taken back, and done")
	await tap(JOY_BUTTON_DPAD_DOWN)
	await tap(JOY_BUTTON_DPAD_RIGHT)
	same([page.look.body, GameData.table("console").look.body[2]], [2, "Broad"], "right changes the build")
	await tap(JOY_BUTTON_DPAD_DOWN)
	await tap(JOY_BUTTON_DPAD_LEFT)
	same(page.look.skin, 0, "left changes the skin")
	await _choose(t.menus, "Begin")
	same(t.menus.screen, "slots", "then where to keep it")
	press(JOY_BUTTON_A, true)
	var up := false
	for i in 4:
		await frames(1)
		up = up or Passage.going
	press(JOY_BUTTON_A, false)
	check(up, "the loading screen is up")
	var m := await _arrive()
	check(m != null and Game.playing and Pad.mode == "play", "and the world is there")
	same([Game.view.name, int(Game.view.look.body), int(Game.view.look.skin)], ["Qw", 2, 0], "with that name and look")
	m.world.site.dig_at(GameData.from_web(Hearthfen.DIG_AT.x, Hearthfen.DIG_AT.y) + Vector3(2, 5.5, 1), 1.0, 9)
	same(m.save(), OK, "it saves")
	same(Journeys.latest().get("name", ""), "Qw", "and the title would offer it")
	await _clear()


func test_continue_load_and_set_aside() -> void:
	SaveGame.write(2, {"realm": {"kind": "local", "name": "Wren", "progress": {"xp": GameData.level_xp[2]}}, "day": 4, "zone": "over"})
	var t := await _title()
	same(_held().text, "Continue", "with a journey kept, Continue comes first")
	check(t.menus._screens.title._last.text.contains("Wren, level 3, day 4"), "and says whose: " + t.menus._screens.title._last.text)
	await _choose(t.menus, "Load")
	check(_held().text.begins_with("Wren") and t.menus._screens.slots._rows[0].disabled, "only what is there can be loaded")
	await tap(JOY_BUTTON_B)
	await _choose(t.menus, "New journey")
	t.menus._screens.create.name_ = "Tam"
	await _choose(t.menus, "Begin")
	same(_held().text, "Place 1: empty", "an empty place is offered first")
	await tap(JOY_BUTTON_DPAD_DOWN)
	await tap(JOY_BUTTON_A)
	same(t.menus.screen, "confirm", "a place that is taken asks")
	await tap(JOY_BUTTON_DPAD_DOWN)
	await tap(JOY_BUTTON_A)
	var m := await _arrive()
	same([Main.slot, Main.newcomer.name], [2, "Tam"], "Tam begins there")
	check(Array(DirAccess.get_files_at(SAVES)).any(func(f: String) -> bool: return f.contains("slot_2_set_aside")), "and Wren is set aside, not deleted")
	check(m != null, "the world is there")
	# and back out to the title
	await tap(JOY_BUTTON_START)
	await _choose(m.systems.menus, "Leave to title")
	await tap(JOY_BUTTON_DPAD_DOWN)
	await tap(JOY_BUTTON_A)
	check(not is_instance_valid(m) or m.is_queued_for_deletion() or Passage.going, "leaving closes the world")
	for i in 600:
		await get_tree().process_frame
		if not Passage.going:
			break
	check(stage.get_children().any(func(c: Node) -> bool: return c is TitleScene), "and ends on the title")
	await _clear()


func test_pages_at_every_size() -> void:
	var t := await _title()
	for view: Vector2i in [Vector2i(1280, 720), Vector2i(1920, 1080)]:
		get_window().size = view
		for size_: int in [80, 140]:
			for edge: int in [0, 10]:
				Settings.put("hud_scale", size_)
				Settings.put("safe_area", edge)
				for id: String in ["title", "slots", "create", "settings", "controls", "credits"]:
					t.menus.open(id, {"for": "new", "who": {"name": "A"}})
					await frames(2)
					var box := Ui.safe_rect(get_viewport().get_visible_rect().size).grow(8.0)
					check(_held() != null, "%s has something chosen" % id)
					check(box.encloses(_held().get_global_rect()), "%s at %s, %d%%, edge %d: what is chosen is on the screen (%s in %s)" % [id, view, size_, edge, _held().get_global_rect(), box])
					if id in ["title", "create", "slots"]:
						var last: Array[Node] = t.menus._screens[id].find_children("*", "Button", true, false).filter(func(b: Button) -> bool: return b.is_visible_in_tree())
						check(box.encloses(last.back().get_global_rect()), "%s at %s, %d%%, edge %d: the last button too (%s in %s)" % [id, view, size_, edge, last.back().get_global_rect(), box])
					if id != "title":
						t.menus.back()
	get_window().size = Vector2i(1280, 720)
	await _clear()
