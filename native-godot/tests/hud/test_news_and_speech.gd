extends Suite
## News does not wipe out what somebody is saying, nor the other way round.
##   godot --headless --fixed-fps 60 --path native-godot res://tests/one_suite.tscn -- tests/hud/test_news_and_speech.gd

const SPEECH := "Take the pick to the copper hill, and mind the edge of the old working: the ground there is not what it was before the bell rang."
const NEWS := "Your pack is full."


func test_each_has_its_place() -> void:
	var m := await start()
	var h := m.hud
	h.say(NEWS)
	await frames(2)
	same([h._line.text, h._news_plate.visible], [NEWS, false], "news alone stands where it always did")
	h.say(SPEECH, 5.0, "Tanic")
	await frames(2)
	same([h._line.text, h._who.text, h._news.text, h._news_plate.visible], [SPEECH, "Tanic", NEWS, true], "he speaks: the news makes room")
	h.say("You carry enough flint.")
	await frames(2)
	same([h._line.text, h._news.text], [SPEECH, "You carry enough flint."], "newer news takes the place of the older, not of his words")
	m.show_screen("bag")
	await frames(2)
	same(h._notice.text, "You carry enough flint.", "a screen carries it too")
	m.show_screen("")
	await frames(240)
	same([h._news_plate.visible, h._line_plate.visible], [false, true], "it goes when its time is up, he speaks on")
	h.say(NEWS)
	h.hush()
	await frames(2)
	same([h._news_plate.visible, h._line_plate.visible], [true, false], "his words cut short leave the news")
	h.hush(true)
	await frames(2)
	check(not h._news_plate.visible, "a new journey begins without either")
	await stop(m)


func test_both_fit_with_any_letters_and_edge() -> void:
	get_window().size = Vector2i(1920, 1080)
	var m := await start()
	m.set_process(false)
	var h := m.hud
	var view := get_viewport()
	for text: int in [80, 100, 120, 140]:
		for edge: int in [0, 5, 10]:
			Settings.put("hud_scale", text)
			Settings.put("safe_area", edge)
			h.told("Isolde", "I am at the mouth of the cave with two bandages left")
			for side: float in [-1.0, 1.0]:
				h.mark(m.player.global_position + m.player.camera.global_basis.x * side * 900.0)
				h.hush(true)
				h.say(SPEECH, 30.0, "Tanic")
				h.say("That save belongs to a newer version of the game, or could not be written. Nothing was changed.", 30.0)
				await frames(4)
				var what := "letters %d, edge %d, side %d: " % [text, edge, side]
				var at := h._news_plate.get_global_rect()
				check(at.size.y > 0.0 and h._page.get_global_rect().grow(1.0).encloses(at), what + "inside: %s in %s" % [at, h._page.get_global_rect()])
				check(not at.intersects(h._line_plate.get_global_rect()), what + "over his words, not on them")
				for c: Control in [h._card, h._radar, h._health, h._breath] + h._chat.get_children():
					check(not c.is_visible_in_tree() or c.modulate.a == 0.0 or not c.get_global_rect().intersects(at), what + "clear of %s" % c.name)
				check(h._mark.modulate.a == 0.0 or not h._mark.covers().intersects(at), what + "clear of the arrow")
	Settings.reset("Interface")
	Settings.reset("Screen")
	await stop(m)
