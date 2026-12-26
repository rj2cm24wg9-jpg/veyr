extends Suite
## The crafting page, worked with the controller alone. What it says and does is the web game's (ui/Crafting.tsx and the
## functions beside it). There a pointer presses the minus, the plus and the button; here left and right say how many and A
## makes them.


## The game with exactly these things in the pack, and the page opened.
func _open(things: Dictionary, in_hand := "") -> Main:
	get_window().size = Vector2i(1920, 1080)
	var m := await start()
	var bag := m.player.bag
	bag.from_data([])
	for id: String in things:
		bag.add(id, things[id])
	for i in bag.stacks.size():
		if bag.stacks[i].def == in_hand:
			bag.equip(i)
	await tap(JOY_BUTTON_DPAD_DOWN)
	same(m.hud.screen, "craft", "D-pad down opens crafting")
	return m


## The name on the row that is lit.
func _row() -> String:
	var b := get_viewport().gui_get_focus_owner() as Button
	return b.text.get_slice("\n", 0).get_slice("   ", 0) if b else "nothing is lit"


## What the page says beside its rows, from the top.
func _words(m: Main) -> Array[String]:
	var out: Array[String] = []
	for l: Label in m.hud._list.find_children("*", "Label", true, false):
		if l.is_visible_in_tree():
			out.append(l.text)
	return out


## The buttons named at the foot: "A Craft, B Back".
func _hints(m: Main) -> String:
	var out: Array[String] = []
	for pair in m.hud._legend.get_children():
		out.append(" ".join(pair.get_children().map(func(c: Node) -> String: return (c as PadGlyph).words() if c is PadGlyph else (c as Label).text)))
	return ", ".join(out)


func test_it_stays_open_for_the_next_thing() -> void:
	var m := await _open({"mat_flint": 2, "mat_wood": 1, "mat_fibre": 2})
	var bag := m.player.bag
	same([_row(), _hints(m)], ["Stone Knife", "A Craft, B Back"], "the first thing that can be made is lit")
	check(_words(m).has("All materials ready"), "and said to be ready: %s" % [_words(m)])
	check(_words(m).has("Flint on a stick. Fast and honest."), "in the web game's words: %s" % [_words(m)])
	await tap(JOY_BUTTON_A)
	same([bag.count_of("wpn_stone_knife"), bag.count_of("mat_flint"), bag.count_of("mat_wood")], [1, 0, 0], "A makes it, and it is paid for")
	same(bag.equipped("main").get("id", ""), "wpn_stone_knife", "straight into an empty hand")
	same([m.hud.screen, _row(), get_tree().paused], ["craft", "Stone Knife", true], "the page stays, still on what was made")
	check(m.hud._notice.text.begins_with("Stone Knife "), "and tells of it: " + m.hud._notice.text)
	await tap(JOY_BUTTON_DPAD_DOWN)
	await tap(JOY_BUTTON_A)
	same([bag.count_of("cons_bandage"), bag.count_of("mat_fibre"), m.hud.screen, _row()], [1, 0, "craft", "Bandage"], "the next is two presses away")
	await tap(JOY_BUTTON_B)
	same([m.hud.screen, get_tree().paused], ["", false], "B leaves")
	await stop(m)


func test_several_at_once() -> void:
	# ten fibre are five bandages, but the pack takes four healing items and one is in it
	var m := await _open({"mat_fibre": 10, "cons_bandage": 1})
	var bag := m.player.bag
	same(_row(), "Bandage", "what can be made is lit, though it is the second row")
	check(_words(m).has("1 / 3") and _hints(m) == "A Craft, D-pad left, D-pad right How many, B Back", "one of three: %s, %s" % [_words(m), _hints(m)])
	await tap(JOY_BUTTON_DPAD_LEFT)
	check(_words(m).has("1 / 3"), "never fewer than one: %s" % [_words(m)])
	for i in 4:
		await tap(JOY_BUTTON_DPAD_RIGHT)
	check(_words(m).has("3 / 3"), "nor more than there can be: %s" % [_words(m)])
	await tap(JOY_BUTTON_DPAD_LEFT)
	check(_words(m).any(func(w: String) -> bool: return w.contains("Fibre 10 / 4")), "what it takes is for that many: %s" % [_words(m)])
	check(_hints(m).begins_with("A Craft 2,"), "and so is the button: " + _hints(m))
	await tap(JOY_BUTTON_A)
	same([bag.count_of("cons_bandage"), bag.count_of("mat_fibre"), m.hud.screen], [3, 6, "craft"], "one press makes both")
	same(_hints(m), "A Craft, B Back", "with room for one more there is nothing to choose")
	await tap(JOY_BUTTON_A)
	same([bag.count_of("cons_bandage"), bag.count_of("mat_fibre"), _hints(m)], [4, 4, "B Back"], "and then the pack takes no more")
	check(_words(m).has("Not enough room for more healing items."), "which it says: %s" % [_words(m)])
	await tap(JOY_BUTTON_A)
	same([bag.count_of("cons_bandage"), bag.count_of("mat_fibre"), m.hud.screen], [4, 4, "craft"], "trying costs nothing")
	await stop(m)


func test_what_is_short_comes_first_with_where_it_grows() -> void:
	var m := await _open({"mat_flint": 2})
	same([_row(), _hints(m)], ["Stone Knife", "B Back"], "with nothing to be made the first row is lit, and no button promises to")
	var words := _words(m)
	var wood := words.find_custom(func(w: String) -> bool: return w.contains("Wood 0 / 1"))
	var flint := words.find_custom(func(w: String) -> bool: return w.contains("Flint 2 / 2"))
	check(words.has("Still missing 1 material"), "how much is missing: %s" % [words])
	check(wood >= 0 and wood < flint, "the wood comes before the flint: %s" % [words])
	same([words[wood + 1] if wood >= 0 else "", words.count("Gather in Hearthfen")], ["Gather in Hearthfen", 1], "and only the wood has to be fetched")
	await tap(JOY_BUTTON_A)
	same([m.hud._notice.text, m.player.bag.count_of("mat_flint"), m.hud.screen], ["Not enough wood.", 2, "craft"], "A says why not, and takes nothing")
	await stop(m)


func test_what_is_carried_can_be_taken_in_hand_here() -> void:
	var m := await _open({"mat_flint": 4, "mat_wood": 2, "wpn_stone_pick": 1}, "wpn_stone_pick")
	var bag := m.player.bag
	check(not _words(m).has("1 / 2"), "there is wood and flint for two, but a second knife is not to be had: %s" % [_words(m)])
	await tap(JOY_BUTTON_A)
	same([bag.count_of("wpn_stone_knife"), bag.equipped("main").id], [1, "wpn_stone_pick"], "with a pick in hand the knife goes into the bag")
	check(_words(m).has("Yours: in your bag") and _hints(m) == "A Equip, B Back", "where it is said to be: %s, %s" % [_words(m), _hints(m)])
	await tap(JOY_BUTTON_A)
	same([bag.equipped("main").id, bag.count_of("mat_flint"), bag.count_of("mat_wood")], ["wpn_stone_knife", 2, 1], "A takes it in hand, and makes nothing")
	same([m.hud.screen, _row(), _hints(m)], ["craft", "Stone Knife", "B Back"], "still here, with nothing more to do to it")
	check(_words(m).has("Yours: in your hand"), "%s" % [_words(m)])
	await stop(m)


## D-pad down opened the page. Going down its rows must not end in closing it.
func test_the_arrow_that_opened_it_only_moves() -> void:
	var m := await _open({})
	var seen: Array[String] = []
	for i in 5:
		await tap(JOY_BUTTON_DPAD_DOWN)
		seen.append(_row())
	same([seen, m.hud.screen], [["Bandage", "Stone Knife", "Bandage", "Stone Knife", "Bandage"] as Array[String], "craft"], "the ends meet")
	await tap(JOY_BUTTON_DPAD_UP)
	same(_row(), "Stone Knife", "and up goes back")
	await tap(JOY_BUTTON_START)
	same(m.hud.screen, "", "Menu leaves")
	await stop(m)


## At a few frames a second a whole press, or several, fall between two pictures. None may be lost.
func test_presses_within_one_picture_all_count() -> void:
	var m := await _open({"mat_fibre": 8})
	for button: JoyButton in [JOY_BUTTON_DPAD_RIGHT, JOY_BUTTON_DPAD_RIGHT, JOY_BUTTON_A]:
		press(button, true)
		press(button, false)
	await frames(3)
	same([m.player.bag.count_of("cons_bandage"), m.player.bag.count_of("mat_fibre"), m.hud.screen], [3, 2, "craft"], "right, right, A: three bandages")
	await stop(m)


func test_one_push_of_the_stick_is_one_more() -> void:
	var m := await _open({"mat_fibre": 8})
	for way: float in [0.55, 0.7, 0.85, 1.0]: # a stick tells of every small move on its way
		axis(JOY_AXIS_LEFT_X, way)
		await frames(2)
	check(_words(m).has("2 / 4"), "one push, one more: %s" % [_words(m)])
	await frames(70)
	check(_words(m).has("4 / 4"), "held, it goes on: %s" % [_words(m)])
	axis(JOY_AXIS_LEFT_X, 0.0)
	await frames(3)
	axis(JOY_AXIS_LEFT_X, -1.0)
	await frames(3)
	check(_words(m).has("3 / 4"), "and back: %s" % [_words(m)])
	axis(JOY_AXIS_LEFT_X, 0.0)
	await tap(JOY_BUTTON_DPAD_UP)
	await tap(JOY_BUTTON_DPAD_DOWN)
	check(_words(m).has("1 / 4"), "another row begins at one again: %s" % [_words(m)])
	await stop(m)


## With friends the world goes on behind the page, and what they win is shared.
func test_it_keeps_up_with_the_pack() -> void:
	var m := await _open({"mat_fibre": 4})
	await tap(JOY_BUTTON_DPAD_RIGHT)
	m.player.bag.add("mat_fibre", 2)
	await frames(3)
	check(_words(m).has("2 / 3") and _row() == "Bandage", "more to make, and the number chosen stays: %s" % [_words(m)])
	m.player.bag.take("mat_fibre", 5)
	await frames(3)
	check(_words(m).has("Still missing 1 material") and _row() == "Bandage" and _hints(m) == "B Back", "or too little: %s, %s" % [_words(m), _hints(m)])
	await stop(m)


func test_it_fits_a_television_at_every_text_size() -> void:
	var m := await _open({})
	for safe: int in [0, 5, 10]:
		for text: int in [80, 100, 140]:
			Settings.put("safe_area", safe)
			Settings.put("hud_scale", text)
			m.show_screen("craft")
			await frames(4)
			var what := "text %d%%, edge %d%%: " % [text, safe]
			var view := get_viewport().get_visible_rect()
			var gap := view.size * safe / 100.0
			var panel := m.hud._panel.get_global_rect()
			check(Rect2(gap, view.size - gap * 2.0).grow(2.0).encloses(panel), what + "the page is inside the safe area: %s" % panel)
			var room := m.hud._scroll.get_global_rect().grow(1.0)
			check(room.encloses(get_viewport().gui_get_focus_owner().get_global_rect()), what + "the lit row is in sight")
			for l: Label in m.hud._list.find_children("*", "Label", true, false):
				check(room.encloses(l.get_global_rect()), what + "in sight without reading on: " + l.text)
				check(l.get_theme_font_size("font_size") >= HudLayout.TEXT, what + "large enough: " + l.text)
	Settings.reset("Screen")
	await stop(m)


## The kinds over the list, as "All 2" and so on, and the one that is lit.
func _kinds(m: Main) -> Array:
	var page: CraftPage = m.hud._list.get_child(0)
	var says: Array[String] = []
	var lit := ""
	for l: Label in page.find_children("*", "Label", true, false):
		if l.has_meta("kind"):
			says.append(l.text)
			if l.get_theme_color("font_color") == Hud.BRIGHT:
				lit = l.get_meta("kind")
	return [says, lit]


func _listed(m: Main) -> Array[String]:
	var out: Array[String] = []
	for b: Button in m.hud._list.find_children("*", "Button", true, false):
		out.append(b.text.get_slice("\n", 0).get_slice("   ", 0))
	return out


func test_kinds_of_recipe() -> void:
	var m := await _open({"mat_flint": 4, "mat_wood": 2, "mat_fibre": 6})
	same(_kinds(m), [["All 2", "Weapons 1", "Consumables 1"], "all"], "what there is to make, by kind, as the web sorts it; a kind with nothing in it is left out")
	same(_listed(m), ["Stone Knife", "Bandage"], "all of it at first")
	await tap(JOY_BUTTON_RIGHT_SHOULDER)
	same([_kinds(m)[1], _listed(m), _row()], ["weapons", ["Stone Knife"], "Stone Knife"], "RB turns to the next kind, and its first is lit")
	await tap(JOY_BUTTON_RIGHT_SHOULDER)
	same([_kinds(m)[1], _listed(m), _row()], ["consumables", ["Bandage"], "Bandage"], "and on")
	await tap(JOY_BUTTON_A)
	same([_kinds(m)[1], _row(), m.player.bag.count_of("cons_bandage")], ["consumables", "Bandage", 1], "what is made leaves the page on its kind")
	await tap(JOY_BUTTON_RIGHT_SHOULDER)
	same(_kinds(m)[1], "all", "after the last comes the first")
	await tap(JOY_BUTTON_LEFT_SHOULDER)
	same(_kinds(m)[1], "consumables", "and LB goes back")
	await tap(JOY_BUTTON_B)
	await tap(JOY_BUTTON_DPAD_DOWN)
	same(_kinds(m)[1], "all", "opened anew it shows everything")
	await stop(m)


## Turning to a shorter list must not move the page under the player's eyes.
func test_the_page_stays_as_large_from_kind_to_kind() -> void:
	var m := await _open({"mat_flint": 9, "mat_wood": 9, "mat_fibre": 9, "mat_stone": 9})
	await tap(JOY_BUTTON_B)
	m.player.global_position = GameData.from_web(6.6, 11.6) + Vector3.UP * 0.1
	await frames(10)
	for text: int in [80, 100, 140]:
		Settings.put("hud_scale", text)
		m.show_screen("craft")
		await frames(4)
		check(_kinds(m)[0].size() > 3, "the village's bench has several kinds: %s" % [_kinds(m)[0]])
		var was := m.hud._panel.get_global_rect()
		for i in _kinds(m)[0].size():
			await tap(JOY_BUTTON_RIGHT_SHOULDER)
			await frames(3)
			# the largest text may need one more line on the card, and that is not cut off
			var off := absf(m.hud._panel.get_global_rect().size.y - was.size.y)
			check(off <= (HudLayout.TEXT if text > 100 else 0), "text %d%%, %s: as large as it was, within %d" % [text, _kinds(m)[1], off])
			check(m.hud._scroll.get_global_rect().grow(1.0).encloses(get_viewport().gui_get_focus_owner().get_global_rect()), "text %d%%, %s: the lit row is in sight" % [text, _kinds(m)[1]])
		m.show_screen("")
	Settings.reset("Screen")
	await stop(m)


## Everything the web game can make has one of its own kinds.
func test_every_recipe_has_a_kind() -> void:
	var known: Array = GameData.table("ui_rules").craftCategory.CRAFT_CATS.map(func(c: Array) -> String: return c[0])
	for list: String in ["recipes", "base_recipes"]:
		for r: Dictionary in GameData.rows(list):
			check(CraftPage.kind_of(r) in known and CraftPage.kind_of(r) != "all", "%s: %s" % [r.id, CraftPage.kind_of(r)])
	same([CraftPage.kind_of({"out": "wpn_iron_pick"}), CraftPage.kind_of({"out": "wpn_graveiron_sword"}), CraftPage.kind_of({"out": "", "improves": {}})], ["tools", "weapons", "structures"], "a pick is a tool, and a better station a structure")
