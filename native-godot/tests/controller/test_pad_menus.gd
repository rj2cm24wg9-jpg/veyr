extends Suite
## A in a menu acts as it goes down, as in the web game (web/src/input/padMenu.ts). Waiting for it to come up loses choices:
## a quick thumb is on the D-pad again before the other has left A, and a friend who writes or knocks has the page drawn
## anew in between.


func lit() -> Button:
	return get_viewport().gui_get_focus_owner() as Button


func page(m: Main) -> TogetherPage:
	return m.hud._list.get_child(0) as TogetherPage


## Puts the light on the row that begins with these words, or with the other ones it may be called by.
func light(m: Main, words: String, or_words := words) -> void:
	for b: Button in m.hud._list.find_children("*", "Button", true, false):
		if b.text.begins_with(words) or b.text.begins_with(or_words):
			b.grab_focus()
			return
	check(false, "there is a row " + words)


func test_a_choice_is_made_as_A_goes_down() -> void:
	var m := await start()
	m.show_screen("pause")
	await frames(3)
	light(m, "Settings", "Options")
	press(JOY_BUTTON_A, true)
	await frames(3)
	same(m.hud.screen, "options", "the page is there with the press")
	var first := lit()
	await frames(60)
	press(JOY_BUTTON_A, false)
	await frames(3)
	same([m.hud.screen, lit()], ["options", first], "A held on and let go chooses nothing in the next page")
	await stop(m)


## Down on A, on with the D-pad, then up from A: how somebody types who has done it before.
func test_quick_thumbs_lose_no_letter() -> void:
	var m := await start()
	m.show_screen("together")
	page(m).go("write")
	await frames(3)
	light(m, "H")
	var word := lit().text
	for way: JoyButton in [JOY_BUTTON_DPAD_RIGHT, JOY_BUTTON_DPAD_RIGHT, JOY_BUTTON_DPAD_DOWN]:
		press(JOY_BUTTON_A, true)
		await frames(2)
		press(way, true)
		await frames(1)
		press(JOY_BUTTON_A, false)
		await frames(2)
		press(way, false)
		await frames(2)
		word += lit().text
	word = word.left(-lit().text.length())
	same([page(m)._board.text.to_lower(), word.length()], [word.to_lower(), 3], "every letter that was pressed is there")
	await stop(m)


func test_news_under_the_thumb_loses_no_choice() -> void:
	var m := await start()
	m.show_screen("together")
	await frames(3)
	light(m, "Enter world code", "Join by address")
	press(JOY_BUTTON_A, true)
	await frames(1)
	Net.changed.emit() # somebody came, went or knocked: every row is made anew
	await frames(1)
	press(JOY_BUTTON_A, false)
	await frames(3)
	check(m.hud._title.text in ["Enter world code", "A friend's address"], "the row that was pressed is what happens: " + m.hud._title.text)
	await stop(m)


## With an action of play on A, the press that ends a menu is still only that.
func test_the_A_that_ends_a_menu_does_nothing_in_play() -> void:
	var m := await start()
	check(Pad.give("attack", PadLayout.A), "attack goes on A")
	m.show_screen("pause")
	await frames(3)
	light(m, "Return")
	press(JOY_BUTTON_A, true)
	await frames(20)
	same([m.hud.screen, m.player.controls], ["", true], "back in play with A still down")
	check(not Pad.held("attack") and m.player.swing_left() <= 0.0, "no swing")
	press(JOY_BUTTON_A, false)
	await frames(3)
	press(JOY_BUTTON_A, true)
	await frames(3)
	press(JOY_BUTTON_A, false) # one hero strikes with the press, another as it is let go
	await frames(3)
	check(m.player.swing_left() > 0.0, "the next press is one")
	Settings.reset("Controller")
	await stop(m)


func test_button_pictures_stand_in_the_middle_of_their_rows() -> void:
	var m := await start()
	for size: int in [80, 100, 140]:
		Settings.put("hud_scale", size)
		m.show_screen("options")
		var p: SettingsPage = m.hud._list.find_children("*", "SettingsPage", true, false)[0]
		p.page = Settings.PAGES.find("Controller")
		p.draw_page()
		await frames(3)
		var seen := p.find_children("Glyph", "PadGlyph", true, false)
		check(seen.size() > 5, "the page shows which button does what")
		for g: PadGlyph in seen:
			var row := (g.get_parent() as Button).get_global_rect()
			check(absf(g.get_global_rect().get_center().y - row.get_center().y) <= 1.0, "%s at %d: picture %s in row %s" % [(g.get_parent() as Button).text, size, g.get_global_rect(), row])
	Settings.reset("Screen")
	await stop(m)
