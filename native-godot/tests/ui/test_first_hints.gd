extends Suite
## The buttons, once, at the start of a journey: who sees them, what puts them away, and that they fit every screen.


func card(m: Main) -> FirstHints:
	var all := m.hud.find_children("*", "FirstHints", true, false)
	return all[0] if all else null


func begun() -> Main:
	var m := await start()
	m._first = true
	m._tell_of_the_save()
	await frames(3)
	return m


func test_only_for_a_journey_just_begun() -> void:
	var m := await start()
	check(card(m) == null, "tests and pictures play nobody's journey")
	m._first = true
	SaveGame.told = "Mended."
	m._tell_of_the_save()
	await frames(2)
	check(card(m) == null, "news of a save that was mended goes first")
	SaveGame.told = ""
	await stop(m)


func test_twelve_seconds() -> void:
	var m := await begun()
	check(card(m) != null and not m.hud._page.visible, "alone on the picture")
	check(not get_tree().paused and m.player.controls, "and the world goes on")
	await frames(60 * 11)
	check(card(m) != null, "still there after 11 s")
	await frames(80)
	check(card(m) == null and m.hud._page.visible, "gone after 12, and the rest is back")
	await stop(m)


func test_any_button_puts_it_away() -> void:
	for how: String in ["button", "trigger", "menu"]:
		var m := await begun()
		match how:
			"button":
				var b := InputEventJoypadButton.new()
				b.button_index = JOY_BUTTON_DPAD_LEFT
				b.pressed = true
				Input.parse_input_event(b)
				await frames(2)
				b = b.duplicate()
				b.pressed = false
				Input.parse_input_event(b)
			"trigger":
				Pad.send("attack", true)
				await frames(1)
				Pad.send("attack", false)
			"menu":
				m.show_screen("pause")
		await frames(3)
		check(card(m) == null, how + " puts it away")
		same(m.hud._page.visible, m.hud.screen == "", how + ": the rest is back, unless a page is open")
		if m.hud.screen:
			m.show_screen("")
			await frames(2)
			check(m.hud._page.visible, "and back once that closes")
		await stop(m)


func test_it_fits() -> void:
	var m := await begun()
	var window := get_window().size
	get_window().size = Vector2i(1280, 720)
	for size: Array in [[80, 5], [100, 5], [120, 10], [140, 5], [140, 10]]:
		Settings.put("hud_scale", size[0])
		Settings.put("safe_area", size[1])
		m.hud.first_hints()
		card(m).close()
		await frames(2)
		m.hud.first_hints()
		for pad: bool in [true, false]:
			Pad.using_pad = pad
			Pad.device_changed.emit()
			await frames(4)
			var view := m.hud._page.get_viewport_rect().size
			var edge: Vector2 = HudLayout.measure(view, Settings.part("safe_area")).edge
			var room := Rect2(edge, view - edge * 2.0)
			check(room.grow(0.5).encloses(card(m).get_global_rect()), "text %d%%, edges %d%%: %s in %s" % [size[0], size[1], card(m).get_global_rect(), room])
			for g: PadGlyph in card(m).find_children("*", "PadGlyph", true, false):
				check(g.words() != "", "a button without a name")
	Pad.using_pad = true
	for id: String in ["hud_scale", "safe_area"]:
		Settings.put(id, {"hud_scale": 100, "safe_area": 5}[id])
	get_window().size = window
	await stop(m)
