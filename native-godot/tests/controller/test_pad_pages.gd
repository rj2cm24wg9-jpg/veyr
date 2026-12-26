extends "res://tests/controller/pad_suite.gd"
## The equipment page and the map, with nothing but a controller.


func press_once(button: int) -> void:
	press(button, true)
	await frames(3)
	press(button, false)
	await frames(3)


func lit() -> Button:
	return get_viewport().gui_get_focus_owner() as Button


func test_a_better_blade_is_put_on() -> void:
	var m := await start()
	m.player.bag.from_data([{"def": "wpn_stone_knife", "count": 1, "equipped": true}, {"def": "wpn_iron_sword", "count": 1}])
	await press_once(JOY_BUTTON_BACK)
	same([m.hud.screen, m.player.controls], ["gear", false], "View opens the equipment page, and the hero stands still")
	check(lit() != null and lit().text == "Main", "the first slot is lit")
	for i in GearScreen.SLOTS.size():
		same(lit().text, GearScreen.SLOTS[i][1], "down goes through the slots")
		await press_once(JOY_BUTTON_DPAD_DOWN)
	same(lit().text, "Main", "and round again")
	await press_once(JOY_BUTTON_A)
	check(lit().text.begins_with(GameData.item("wpn_stone_knife").name), "what fits the slot, " + lit().text)
	await press_once(JOY_BUTTON_DPAD_DOWN)
	check(lit().text.contains("damage over your"), "how it compares is said: " + lit().text)
	await press_once(JOY_BUTTON_A)
	same(m.player.bag.equipped("main").id, "wpn_iron_sword", "A puts it on")
	same([m.hud.screen, lit().text], ["gear", "Main"], "and the slots are back, the same one lit")
	await press_once(JOY_BUTTON_DPAD_DOWN)
	await press_once(JOY_BUTTON_A)
	check(m.hud.screen == "gear" and lit() == null, "an empty slot with nothing for it says so")
	await press_once(JOY_BUTTON_B)
	same(lit().text, "Off", "B goes one back")
	await press_once(JOY_BUTTON_B)
	same([m.hud.screen, m.player.controls], ["", true], "and then to the game")
	await stop(m)


func test_the_map_shows_what_is_known() -> void:
	var m := await start()
	await press_once(JOY_BUTTON_DPAD_RIGHT)
	same(m.hud.screen, "map", "D-pad right opens the map")
	var page: MapScreen = m.hud._list.find_children("*", "MapScreen", true, false)[0]
	var kinds: Array = page._now.marks.map(func(d: Dictionary) -> String: return d.k)
	same(kinds.slice(0, 2), ["me", "goal"], "ourselves first, then where to go")
	check(kinds.has("npc"), "and the people near by")
	same(lit().text, "You", "ourselves are lit")
	await press_once(JOY_BUTTON_DPAD_DOWN)
	check(page._said.text.begins_with("Objective: ") and page._lit == 1, "the next mark says what it is: " + page._said.text)
	var at := page.pins()
	for i in at.size():
		check(Rect2(Vector2.ZERO, page._field.size).has_point(at[i]), "%s is on the paper" % page._ids[i])
	var board := page.spot(Hearthfen.BOARD_AT.x, Hearthfen.BOARD_AT.y)
	check(page.spot(Hearthfen.BOARD_AT.x, 100).y < board.y and page.spot(100, Hearthfen.BOARD_AT.y).x > board.x, "north is up and east on the right, as on the web game's")
	await press_once(JOY_BUTTON_DPAD_RIGHT)
	same(m.hud.screen, "", "the button that opened it closes it")
	await stop(m)


func test_the_map_keeps_the_cave_journal() -> void:
	var m := await start()
	var p := m.player.progress
	same(m.chart().caves, [], "a hidden cave is not told of")
	var l: CaveNet.Live = m.world.site.land.of_land().rock().net.live.filter(func(o: CaveNet.Live) -> bool: return o.id == "cave_mosshollow")[0]
	var at := CaveJournal.on_plan(l, l.rooms[0].at)
	p.walked(l.id, at.x, at.y - 6.0)
	var told: Array = m.chart().caves
	same([told.size(), told[0].name, told[0].sketches.size()], [1, "Moss Hollow", 0], "at its mouth the cave is found, its sight not yet")
	at = CaveJournal.on_plan(l, l.rooms[1].at)
	p.walked(l.id, at.x, at.y)
	same(m.chart().caves[0].sketches.map(func(s: Dictionary) -> String: return s.title), ["The Glowcap Grotto"], "in the grotto its page is written")
	var again := Progress.new()
	again.from_data(JSON.parse_string(JSON.stringify(p.to_data())))
	same(again.survey, p.survey, "and saved")
	await press_once(JOY_BUTTON_DPAD_RIGHT)
	var page: MapScreen = m.hud._list.find_children("*", "MapScreen", true, false)[0]
	check(not page._page.visible, "the map lies open first")
	for i in page._ids.size() - 2:
		await press_once(JOY_BUTTON_DPAD_DOWN)
	same([lit().text, page._page.visible], ["Moss Hollow", false], "the cave has its line")
	check(page._said.text.contains("Beginner"), "that says how hard it is: " + page._said.text)
	await press_once(JOY_BUTTON_DPAD_DOWN)
	same([lit().text, page._page.visible], ["The Glowcap Grotto", true], "and its page lies over the map")
	check(page._field.size.y >= page._page.get_combined_minimum_size().y, "whole: %s in %s" % [page._page.get_combined_minimum_size(), page._field.size])
	await press_once(JOY_BUTTON_DPAD_UP)
	check(not page._page.visible, "and is put away again")
	await stop(m)


func test_the_fog_lifts_where_the_hero_walks_and_is_kept() -> void:
	var m := await start()
	m.chart()
	var p := m.player.progress
	var before := Survey.percent(Survey.read(p.survey[Main.ZONE]))
	check(before > 0 and before < 10, "a new journey knows the ground it stands on: %d%%" % before)
	m.player.global_position = m.world.ring + Vector3(0, 0.2, 0)
	await frames(45)
	check(Survey.percent(Survey.read(p.survey[Main.ZONE])) > before, "and more once it has gone somewhere")
	var again := Progress.new()
	again.from_data(JSON.parse_string(JSON.stringify(p.to_data())))
	same(again.survey, p.survey, "it is saved")
	again.from_data({"xp": 5})
	same(again.survey, {}, "a save from before the map still opens")
	await stop(m)


func test_both_fit_at_every_size() -> void:
	var m := await start()
	for size: int in [80, 100, 140]:
		Settings.put("hud_scale", size)
		for which: String in ["gear", "map"]:
			m.show_screen(which)
			await frames(6)
			var view := get_viewport().get_visible_rect()
			check(view.encloses(m.hud._panel.get_global_rect()), "%s at %d%% stays on the screen" % [which, size])
			if which == "map":
				check(m.hud._list.get_combined_minimum_size().y <= m.hud._scroll.size.y + 1.0, "the map at %d%% needs no scrolling" % size)
			m.show_screen("")
			await frames(3)
	Settings.reset("Screen")
	Settings.reset("Interface")
	await stop(m)
