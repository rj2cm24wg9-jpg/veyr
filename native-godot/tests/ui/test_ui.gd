extends Suite
## The HUD and the menus, with a controller, at the sizes a television may have.


func _press_all(m: Main, wanted: String) -> void:
	Events.screen_wanted.emit(wanted, {})
	await frames(3)
	same(m.systems.menus.screen, wanted, "opens")


func _held() -> Control:
	return get_viewport().gui_get_focus_owner()


## Every button that can be chosen in a screen is reached with the D-pad alone, and something is always chosen.
func _walk(menus: Menus, node: Control, what: String) -> void:
	var want: Array[Button] = []
	_buttons(node, want)
	var seen: Dictionary = {}
	var line: Array[Control] = [_held()]
	seen[_held()] = true
	while not line.is_empty():
		var at: Control = line.pop_back()
		for way: String in ["up", "down", "left", "right"]:
			if not is_instance_valid(at) or not at.is_visible_in_tree():
				continue
			at.grab_focus()
			Pad.menu.emit(way, true)
			var now := _held()
			if now == null:
				check(false, "%s: nothing is chosen after %s" % [what, way])
				menus.refocus()
			elif not seen.has(now):
				seen[now] = true
				line.append(now)
	for b in want:
		if b.is_visible_in_tree() and not seen.has(b):
			check(false, "%s: cannot reach %s" % [what, b.text if b.text else str(b.get_path())])
	check(seen.size() > 0, what + " has something to choose")


func _buttons(under: Node, out: Array[Button]) -> void:
	for c in under.get_children():
		if c is Button and c.focus_mode == Control.FOCUS_ALL and c.is_visible_in_tree():
			out.append(c)
		_buttons(c, out)


func test_every_screen_by_controller() -> void:
	var m := await start()
	await give("arm_hide_cap") if not GameData.item("arm_hide_cap").is_empty() else await give("cons_bread", 2)
	var menus: Menus = m.systems.menus
	for id: String in ["bag", "gear", "craft", "journal", "map", "pause", "settings", "controls", "credits"]:
		if not menus.has(id):
			continue
		await _press_all(m, id)
		check(get_tree().paused and Pad.mode == "menu", id + " stops time")
		await _walk(menus, menus._screens[id], id)
		await tap(JOY_BUTTON_B)
		if menus.screen:
			await tap(JOY_BUTTON_B)
		same(menus.screen, "", id + ": B closes it")
		check(not get_tree().paused and Pad.mode == "play", id + ": and play goes on")
	await stop(m)


func test_tabs_and_way_back() -> void:
	var m := await start()
	var menus: Menus = m.systems.menus
	await tap(JOY_BUTTON_DPAD_UP)
	same(menus.screen, "bag", "D-pad up opens the bag")
	await tap(JOY_BUTTON_RIGHT_SHOULDER)
	same(menus.screen, "gear", "RB goes on")
	await tap(JOY_BUTTON_LEFT_SHOULDER)
	await tap(JOY_BUTTON_LEFT_SHOULDER)
	same(menus.screen, "pause", "LB goes back round to the last")
	for i in 4:
		await tap(JOY_BUTTON_DPAD_DOWN)
	await tap(JOY_BUTTON_A)
	same(menus.screen, "confirm", "start again asks first")
	same((_held() as Button).text, "No, go back", "and no is chosen")
	await tap(JOY_BUTTON_A)
	same(menus.screen, "pause", "no goes back")
	same((_held() as Button).text, "Start again", "to where it was")
	await tap(JOY_BUTTON_B)
	same(menus.screen, "", "B closes")
	Play.online = true
	await tap(JOY_BUTTON_START)
	check(menus.screen == "pause" and not get_tree().paused, "with others, the world goes on")
	Play.online = false
	await tap(JOY_BUTTON_START)
	same(menus.screen, "", "Menu closes it too")
	await stop(m)


func test_another_lane_adds_a_screen() -> void:
	var m := await start()
	var shop := VBoxContainer.new()
	shop.add_child(Ui.button("Buy", func() -> void: pass))
	m.systems.menus.register("shop", shop)
	Events.screen_wanted.emit("shop", {"id": "x"})
	await frames(2)
	check(shop.is_visible_in_tree() and (_held() as Button).text == "Buy", "a plain control works as a screen")
	await tap(JOY_BUTTON_B)
	check(not shop.visible, "and B leaves it")
	Events.screen_wanted.emit("nobody", {})
	await frames(2)
	same(m.systems.menus.screen, "", "a screen nobody has added is let be")
	await stop(m)


func test_bag() -> void:
	var m := await start()
	await give("mat_copper", 3)
	await tap(JOY_BUTTON_DPAD_UP)
	var first: String = Play.items()[0].def
	var second: String = Play.items()[1].def
	await tap(JOY_BUTTON_X)
	await tap(JOY_BUTTON_DPAD_RIGHT)
	await tap(JOY_BUTTON_A)
	same([Play.items()[0].def, Play.items()[1].def], [second, first], "X then A moves a thing")
	await tap(JOY_BUTTON_X)
	await tap(JOY_BUTTON_B)
	same(m.systems.menus.screen, "bag", "B lets go of what is being moved, and stays")
	var had := Play.items().size()
	for i in Play.items().size():
		if Play.items()[i].def == "mat_copper":
			m.systems.menus._screens.bag._slots[i].grab_focus()
	await tap(JOY_BUTTON_Y)
	same(m.systems.menus.screen, "confirm", "dropping asks")
	await tap(JOY_BUTTON_DPAD_DOWN)
	await tap(JOY_BUTTON_A)
	same([Play.count("mat_copper"), Play.items().size(), m.systems.menus.screen], [0, had - 1, "bag"], "and then it is gone")
	check(_held() != null and _held().is_visible_in_tree(), "something is still chosen")
	await give("mat_meat", 2)
	Play.realm.food = 40.0
	Play.refresh("bag")
	await frames(2)
	for i in Play.items().size():
		if Play.items()[i].def == "mat_meat":
			m.systems.menus._screens.bag._slots[i].grab_focus()
	await tap(JOY_BUTTON_A)
	same(Play.count("mat_meat"), 1, "raw meat can be eaten from the bag")
	await stop(m)


func test_gear_compares() -> void:
	var m := await start()
	await give("wpn_steel_sword")
	await tap(JOY_BUTTON_BACK)
	same(m.systems.menus.screen, "gear", "View opens the gear")
	var better := GearMath.compare("wpn_steel_sword", Play.items())
	same(better.tone, "up", "steel beats what the hero starts with")
	check(better.text.begins_with("+") and better.text.contains("damage over your"), "and says by how much: " + better.text)
	await tap(JOY_BUTTON_DPAD_RIGHT)
	var pack: Object = m.systems.menus._screens.gear
	for i in pack._choices.size():
		if pack._choices[i].visible and pack._choices[i].get_meta("words").text == GameData.item("wpn_steel_sword").name:
			pack._choices[i].grab_focus()
	await tap(JOY_BUTTON_A)
	same(Play.equipped("main").get("id", ""), "wpn_steel_sword", "A holds it")
	same(GearMath.compare("wpn_steel_sword", Play.items()), {}, "nothing to compare with itself")
	await stop(m)


func test_hud_stays_on_the_screen() -> void:
	var m := await start()
	var hud: Hud = m.systems.hud
	Events.objective.emit("Answer Cookie, in the ring north of Hearthfen")
	Events.subtitle.emit("Mara", "That bell rang twice, and there is only one bell in Hearthfen that I know of.", 60.0)
	Events.said.emit("You cannot carry any more of that.", 60.0, "bad")
	await give("mat_copper", 3)
	hud._boss.visible = true
	hud._target.visible = true
	Tick.drop(hud)
	hud._prompt.text = "Talk to Mara Fenwright"
	hud._prompt_box.visible = true
	for view: Vector2i in [Vector2i(1280, 720), Vector2i(1920, 1080)]:
		get_window().size = view
		for size_: int in [80, 100, 140]:
			for edge: int in [0, 10]:
				Settings.put("hud_scale", size_)
				Settings.put("safe_area", edge)
				await frames(3)
				var what := "%s at %d%%, edge %d" % [view, size_, edge]
				var box := Ui.safe_rect(get_viewport().get_visible_rect().size).grow(2.0)
				var parts: Array[Control] = [hud._vitals, hud._objective, hud._hotbar, hud._prompt_box, hud._line, hud._subtitle, hud._boss]
				for i in parts.size():
					var r := parts[i].get_global_rect()
					check(box.encloses(r), "%s: %s is inside the safe area (%s in %s)" % [what, parts[i].get_class(), r, box])
					for k in range(i + 1, parts.size()):
						if not (parts[i] in [hud._line] or parts[k] in [hud._line]):
							check(not r.grow(-1.0).intersects(parts[k].get_global_rect().grow(-1.0)), "%s: %d and %d do not overlap" % [what, i, k])
	get_window().size = Vector2i(1280, 720)
	await stop(m)


func test_words_and_gains() -> void:
	var m := await start()
	var hud: Hud = m.systems.hud
	await give("mat_wood", 2)
	await give("mat_wood", 3)
	var up := hud._gains.filter(func(g: Dictionary) -> bool: return g.left > 0.0 and g.id == "mat_wood")
	same([up.size(), up[0].n], [1, 5], "the same thing twice is one line")
	Events.subtitle.emit("Aldric", "Mind the step.", 5.0)
	await frames(3)
	check(hud._subtitle.visible, "a subtitle shows")
	Settings.put("subtitles", false)
	await frames(3)
	check(not hud._subtitle.visible, "and not when they are off")
	await stop(m)


func test_craft_says_what_is_missing() -> void:
	var m := await start()
	Events.screen_wanted.emit("craft", {"station": "bench"})
	await frames(3)
	var page: Object = m.systems.menus._screens.craft
	var r: Dictionary = {}
	for i in page._recipes.size():
		if r.is_empty() and page._recipes[i].station == "bench" and int(page._recipes[i].get("level", 1)) <= 1 and page._state(page._recipes[i])[2] == "need":
			r = page._recipes[i]
			page._rows[i].grab_focus()
	check(not r.is_empty(), "something can be made at the bench at level 1")
	check(page._why.text.contains("short"), "it says what is missing")
	var had := Play.count(r.out)
	await tap(JOY_BUTTON_A)
	same(Play.count(r.out), had, "and does not make it")
	for n: Dictionary in r.inputs:
		await give(n.id, int(n.n))
	await frames(2)
	check(page._why.text.begins_with("Ready"), "with everything in the bag it is ready")
	await tap(JOY_BUTTON_A)
	same(Play.count(r.out), had + 1, "A makes it: " + r.name)
	check(_held() != null, "and something is still chosen")
	await stop(m)


func test_settings_by_controller() -> void:
	var m := await start()
	var menus: Menus = m.systems.menus
	var told: Array[String] = []
	for s: String in SettingWords.SECTIONS:
		for row: Array in SettingWords.SECTIONS[s]:
			told.append(row[0])
			check(str(row[2]).length() > 5, row[0] + " is explained")
	for k: String in Settings.DEFAULTS:
		check(k in ["pad", "keys"] or k in told, k + " has a row")
	await tap(JOY_BUTTON_START)
	await tap(JOY_BUTTON_DPAD_DOWN)
	await tap(JOY_BUTTON_DPAD_DOWN)
	await tap(JOY_BUTTON_A)
	same(menus.screen, "settings", "the menu leads to the settings")
	await tap(JOY_BUTTON_DPAD_DOWN)
	await tap(JOY_BUTTON_DPAD_RIGHT)
	same(int(Settings.num("look")), 110, "right turns look speed up")
	for i in 3:
		await tap(JOY_BUTTON_RIGHT_SHOULDER)
	await tap(JOY_BUTTON_DPAD_RIGHT)
	same(int(Settings.num("hud_scale")), 105, "RB leads to the interface page")
	await tap(JOY_BUTTON_Y)
	await tap(JOY_BUTTON_DPAD_DOWN)
	await tap(JOY_BUTTON_A)
	same([int(Settings.num("hud_scale")), int(Settings.num("look"))], [100, 110], "Y puts this page back, and no other")
	await tap(JOY_BUTTON_RIGHT_SHOULDER)
	await tap(JOY_BUTTON_A)
	check(Settings.on("voice_chat"), "voice chat is one switch (%s, %s)" % [menus.screen, _held()])
	await stop(m)


func test_buttons_can_be_moved() -> void:
	var m := await start()
	Events.screen_wanted.emit("controls", {})
	await frames(3)
	var page: Object = m.systems.menus._screens.controls
	page._rows.dodge.grab_focus()
	await tap(JOY_BUTTON_A)
	await tap(JOY_BUTTON_Y)
	same([Pad.code_of("dodge"), Pad.code_of("swap")], [3, 1], "dodge goes to Y, and what was there takes B")
	check(page._say.text.contains("moved to B"), "and the page says so: " + page._say.text)
	page._rows.map.grab_focus()
	await tap(JOY_BUTTON_A)
	press(JOY_BUTTON_LEFT_SHOULDER, true)
	await frames(2)
	await tap(JOY_BUTTON_DPAD_UP)
	press(JOY_BUTTON_LEFT_SHOULDER, false)
	await frames(2)
	same(Pad.code_of("map"), 112, "LB + D-pad up can be used")
	page._rows.attack.grab_focus()
	await tap(JOY_BUTTON_A)
	press(JOY_BUTTON_LEFT_SHOULDER, true)
	await tap(JOY_BUTTON_X)
	press(JOY_BUTTON_LEFT_SHOULDER, false)
	await frames(2)
	same(Pad.code_of("attack"), 7, "a held action cannot live on LB")
	check(page._say.text.contains("held down"), "and the page says why")
	await tap(JOY_BUTTON_B)
	same(m.systems.menus.screen, "", "B leaves")
	await stop(m)


func test_weapon_ring() -> void:
	var m := await start()
	await give("wpn_steel_sword")
	var ring: Wheel = m.systems.wheel
	press(JOY_BUTTON_Y, true)
	await frames(25)
	check(ring.open and not get_tree().paused and Pad.mode == "play", "holding Y brings up the ring, and time goes on")
	var yaw := m.hero.heading
	var place := -1
	for i in ring._stacks.size():
		if ring._stacks[i].def == "wpn_steel_sword":
			place = i
	var way := ring._way(place)
	axis(JOY_AXIS_RIGHT_X, way.x)
	axis(JOY_AXIS_RIGHT_Y, way.y)
	await frames(4)
	same(m.hero.heading, yaw, "the stick points, and does not turn the view")
	press(JOY_BUTTON_Y, false)
	await frames(3)
	axis(JOY_AXIS_RIGHT_X, 0.0)
	axis(JOY_AXIS_RIGHT_Y, 0.0)
	await frames(2)
	same(Play.equipped("main").get("id", ""), "wpn_steel_sword", "letting go takes what it pointed at")
	check(not ring.open and not Pad.look_taken, "and the stick turns the view again")
	await tap(JOY_BUTTON_Y)
	check(Play.equipped("main").get("id", "") != "wpn_steel_sword" and not ring.open, "a quick press only changes")
	await stop(m)


## Right on the map is right in front of the hero, whichever way the land's numbers run.
func test_map_agrees_with_the_eyes() -> void:
	var m := await start()
	await tap(JOY_BUTTON_DPAD_RIGHT)
	same(m.systems.menus.screen, "map", "the map opens")
	var page: Object = m.systems.menus._screens.map
	var here := Vector2(m.hero.global_position.x, m.hero.global_position.z)
	var ahead := Vector3(sin(m.hero.heading), 0, cos(m.hero.heading))
	var right := ahead.cross(Vector3.UP)
	var land := Rect2(here - Vector2(50, 50), Vector2(100, 100))
	var from: Vector2 = page._spot(here, land, 1.0)
	var up: Vector2 = page._spot(here + Vector2(ahead.x, ahead.z) * 10.0, land, 1.0) - from
	var side: Vector2 = page._spot(here + Vector2(right.x, right.z) * 10.0, land, 1.0) - from
	check(up.angle_to(side) > 1.5 and up.angle_to(side) < 1.6, "the right hand is a quarter turn clockwise of the way ahead")
	await stop(m)


func test_map_at_a_shrine_offers_the_way() -> void:
	var m := await start()
	Play.realm.member_flags["sh_forest"] = true
	Play.refresh("flags")
	Events.screen_wanted.emit("map", {"here": "forest"})
	await frames(3)
	var gone: Array = []
	Events.travel_wanted.connect(func(s: String) -> void: gone.append(s), CONNECT_ONE_SHOT)
	check(_held() != null and _held().text != "" , "a shrine to go to is chosen")
	await tap(JOY_BUTTON_A)
	same([gone, m.systems.menus.screen], [["hearthfen"], ""], "A sends the hero there and closes the map")
	await stop(m)
