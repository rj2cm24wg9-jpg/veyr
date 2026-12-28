extends Node
## The controller: layouts, remapping, sticks and triggers, moving through menus, prompts, and a HUD that fits a television.

var _checks := 0
var _failed := 0


func ok(good: bool, what: String, seen: Variant = "") -> void:
	_checks += 1
	if not good:
		_failed += 1
		print("  FAIL %s  %s" % [what, seen])


func same(got: Variant, want: Variant, what: String) -> void:
	ok(got == want, what, "got %s, want %s" % [got, want])


func frames(n: int) -> void:
	for i in n:
		await get_tree().process_frame


func press(button: JoyButton) -> void:
	for down: bool in [true, false]:
		var e := InputEventJoypadButton.new()
		e.button_index = button
		e.pressed = down
		e.pressure = 1.0 if down else 0.0
		Input.parse_input_event(e)
		await frames(3)


func key(k: Key) -> void:
	for down: bool in [true, false]:
		var e := InputEventKey.new()
		e.physical_keycode = k
		e.keycode = k
		e.pressed = down
		Input.parse_input_event(e)
		await frames(3)


func axis(a: JoyAxis, v: float) -> void:
	var e := InputEventJoypadMotion.new()
	e.axis = a
	e.axis_value = v
	Input.parse_input_event(e)
	await frames(3)


func _screen(size: Vector2i) -> void:
	get_window().size = size
	await frames(2)


func lit() -> Control:
	return get_viewport().gui_get_focus_owner()


func _ready() -> void:
	Main.saving = false
	Engine.max_fps = 0
	Settings.file = "user://test_controller_%d.json" % OS.get_process_id()
	Settings.reset("Interface") # the player's own text size was read as the engine started
	Settings.read()
	Settings.changed.emit("buttons")
	# with no screen the window is square, and everything fits a square
	await _screen(Vector2i(1920, 1080))
	ok(get_viewport().get_visible_rect().size.is_equal_approx(Vector2(1280, 720)), "the shape of a television", get_viewport().get_visible_rect())
	_layouts()
	_kept_layouts()
	_curves()
	_fits_a_television()
	await _sticks_and_triggers()
	await _runs()
	await _prompts()
	await _the_settings()
	await _menus()
	await _remap_in_the_options()
	await _every_screen_by_controller()
	await _held_and_pushed()
	await _two_controllers()
	await _the_deep_too()
	await _reads_from_a_sofa()
	_cost()
	Settings.write()
	DirAccess.remove_absolute(Settings.file)
	print("RESULT %s %d checks, %d failed" % ["PASS" if _failed == 0 else "FAIL", _checks, _failed])
	get_tree().quit(1 if _failed else 0)


func _whole(codes: Dictionary, what: String) -> void:
	var used := {}
	for a: String in GameData.pad:
		ok(codes.has(a) and not used.has(codes.get(a)), what + ": a button of its own for " + a, codes.get(a))
		used[codes.get(a)] = true


func _layouts() -> void:
	var t := GameData.pad
	var now := PadLayout.codes(t, {})
	for a: String in t:
		same(now[a], int(t[a].code), "shipping button for " + a)
	same(PadLayout.changes(t, now), {}, "nothing to keep when nothing changed")
	# every action that moves, to every button that takes one
	var bad := 0
	for a: String in t:
		for code in 120:
			var next := PadLayout.trade(t, now, a, code)
			var may := not a in ["pause", "gear", "hotPrevious"] and code % 100 < 16 and not code % 100 in [4, 8, 9]
			# what is held down cannot live behind LB, neither by choice nor by losing its button to something that does
			var held := ["attack", "block", "sprint"]
			may = may and not (a in held and code >= 100) and not (now[a] >= 100 and now.find_key(code) in held)
			if next.is_empty() == may:
				bad += 1
			elif may and (next[a] != code or next.values().size() != t.size() or PadLayout.codes(t, PadLayout.changes(t, next)) != next):
				bad += 1
	same(bad, 0, "every trade is allowed or refused rightly, and is the same when read back")
	ok(Pad.give("ember", 0), "an action leaves the LB layer")
	same([Pad.label("ember"), Pad.label("lock")], ["A", "LB + X"], "and target lock takes its place there")
	Settings.reset("Controller")
	same(Pad.label("ember"), "LB + X", "the page's reset puts it back")
	# in the web game's own words (web/src/input/pad.ts)
	same(Pad.move("attack", 103), t.attack.label + " is held down, so it cannot share LB.", "a held action does not go behind LB")
	same(Pad.move("ember", 7), t.attack.label + " is held down, so it cannot move to LB + X.", "nor is it pushed there")
	same(Pad.move("attack", 9), "That button cannot be used.", "Menu stays Menu")
	same(PadLayout.changes(t, Pad._codes), {}, "and none of that moved anything")
	same(Pad.move("interact", 5), "%s is now RB. %s moved to X." % [t.interact.label, t.hotNext.label], "a trade says what went where")
	Settings.reset("Controller")


func _kept_layouts() -> void:
	var t := GameData.pad
	for kept: Dictionary in [{"attack": 9}, {"attack": 4}, {"attack": -3}, {"attack": 900}, {"attack": "RT"}, {"pause": 3},
			{"attack": 1}, {"attack": 1, "dodge": 1}, {"gone": 2}, {"attack": 3.0, "swap": 7.0}, {"lock": 101, "sprint": 101}]:
		_whole(PadLayout.codes(t, kept), str(kept))
		same(PadLayout.codes(t, kept).pause, 9, "Menu is still Menu")
	same(PadLayout.codes(t, {"attack": 3.0, "swap": 7.0}).attack, 3, "a good layout is kept")
	var f := FileAccess.open(Settings.file, FileAccess.WRITE)
	f.store_string(JSON.stringify({"version": 1, "values": {"look_speed": 130}, "buttons": {"dodge": 0, "lock": 1, "attack": [], "pause": 2}}))
	f.close()
	Settings.read()
	Settings.changed.emit("buttons")
	same([Pad.label("dodge"), Pad.label("lock"), Pad.label("attack"), Pad.label("pause")], ["A", "B", "RT", "Menu"], "an older file is read and repaired")
	same([Settings.value("look_speed"), Settings.value("look_curve")], [130, "even"], "and what it lacks is at its default")
	Settings.reset("Controller")


func _curves() -> void:
	for how: String in Settings.ALL.look_curve.of:
		same(PadLayout.bend(Vector2.ZERO, how), Vector2.ZERO, how + ": rest is rest")
		ok(PadLayout.bend(Vector2(0, 1), how).is_equal_approx(Vector2(0, 1)), how + ": full tilt is full speed")
		var last := 0.0
		var rises := true
		for i in range(1, 21):
			var v := PadLayout.bend(Vector2(i / 20.0, 0), how).x
			rises = rises and v > last
			last = v
		ok(rises, how + ": more tilt is always more speed")
	ok(PadLayout.bend(Vector2(0.3, 0), "finest").x < PadLayout.bend(Vector2(0.3, 0), "fine").x, "finest is slower than fine near the middle")
	ok(not PadLayout.pulled(false, 0.3, 0.35) and PadLayout.pulled(false, 0.36, 0.35), "a trigger acts at its point")
	ok(PadLayout.pulled(true, 0.3, 0.35) and not PadLayout.pulled(true, 0.2, 0.35), "and holds through a small slip")
	ok(not PadLayout.pulled(true, 0.0, 0.1), "and is always let go at rest")


func _fits_a_television() -> void:
	for screen: Vector2 in [Vector2(1280, 720), Vector2(1720, 720), Vector2(1280, 960)]:
		for size: int in range(80, 141, 10):
			for safe in 11:
				var view := screen / (size / 100.0)
				var fit := HudLayout.measure(view, safe / 100.0)
				var room: Vector2 = view - fit.edge * 2.0
				var what := "%s text %d%% edge %d%%" % [screen, size, safe]
				ok(fit.side >= 150.0 and fit.edge.x + fit.side <= (view.x - fit.boss) / 2.0, what + ": objective is clear of the boss bar", fit)
				ok(fit.slot * 7.0 + 24.0 <= room.x + 0.1, what + ": hotbar is inside", fit)
				ok(fit.list.y >= 200.0 and fit.list.y + HudLayout.AROUND_LIST <= room.y + 0.1 and fit.list.x < room.x, what + ": menu is inside", fit)


func _sticks_and_triggers() -> void:
	Settings.put("dead_right", 20)
	await axis(JOY_AXIS_RIGHT_X, 0.18)
	same(Pad.look_stick(), Vector2.ZERO, "inside the dead zone nothing moves")
	await axis(JOY_AXIS_RIGHT_X, 0.6)
	ok(absf(Pad.look_stick().x - 0.5) < 0.01, "past it, speed starts from nothing", Pad.look_stick())
	Settings.put("look_curve", "finest")
	ok(Pad.look_stick().x < 0.25, "the curve reaches the camera", Pad.look_stick())
	Settings.put("swap_sticks", true)
	await frames(2)
	await axis(JOY_AXIS_RIGHT_X, 0.61)
	same(Pad.look_stick(), Vector2.ZERO, "swapped: the right stick no longer looks")
	ok(Input.get_axis("move_left", "move_right") > 0.4, "it walks")
	ok(is_equal_approx(InputMap.action_get_deadzone("move_left"), 0.2), "and keeps its own dead zone")
	await axis(JOY_AXIS_RIGHT_X, 0.0)
	Settings.put("trigger_point", 80)
	await axis(JOY_AXIS_TRIGGER_RIGHT, 0.6)
	ok(not Pad.held("attack"), "a long pull is asked for")
	await axis(JOY_AXIS_TRIGGER_RIGHT, 0.85)
	ok(Pad.held("attack"), "and given")
	await axis(JOY_AXIS_TRIGGER_RIGHT, 0.75)
	ok(Pad.held("attack"), "a small slip does not let go")
	await axis(JOY_AXIS_TRIGGER_RIGHT, 0.0)
	ok(not Pad.held("attack"), "letting go does")
	Settings.reset("Controller")


## L3 is pressed once to run, and running ends with the stick; or it is held, if the player likes that better.
func _runs() -> void:
	await axis(JOY_AXIS_LEFT_Y, -1.0)
	await press(JOY_BUTTON_LEFT_STICK)
	ok(Pad.held("sprint"), "one press of L3 runs on")
	await press(JOY_BUTTON_LEFT_STICK)
	ok(not Pad.held("sprint"), "a second one walks")
	await press(JOY_BUTTON_LEFT_STICK)
	await axis(JOY_AXIS_LEFT_Y, 0.0)
	ok(not Pad.held("sprint"), "and the stick let go ends it")
	await axis(JOY_AXIS_LEFT_Y, -1.0)
	ok(not Pad.held("sprint"), "for good")
	Settings.put("hold_sprint", true)
	_hold(JOY_BUTTON_LEFT_STICK, true)
	await frames(2)
	ok(Pad.held("sprint"), "held to run")
	_hold(JOY_BUTTON_LEFT_STICK, false)
	await frames(2)
	ok(not Pad.held("sprint"), "and let go to walk")
	await axis(JOY_AXIS_LEFT_Y, 0.0)
	Settings.reset("Controller")


## A setting does something, or has no row; and what is chosen for the sound is what is heard.
func _the_settings() -> void:
	var m := await _start()
	for id: String in Settings.LOUD:
		same(snappedf(Sound.volume(Settings.LOUD[id]), 0.01), snappedf(Settings.part(id), 0.01), id + " as the game begins")
	Settings.put("vol_music", 30)
	same(snappedf(Sound.volume("music"), 0.01), 0.3, "quieter music is quieter")
	Settings.reset("Sound")
	same(snappedf(Sound.volume("music"), 0.01), 0.6, "and back")
	m.show_screen("options")
	var page := m.hud._list.get_child(0) as SettingsPage
	var seen: Array[String] = []
	for p in Settings.PAGES.size():
		await frames(1)
		for b in MenuFocus.buttons(page):
			seen.append(b.text.strip_edges())
		page.turn(1)
	# the sticks changed over for play: in here the left one still only chooses, and the right one reads on
	Settings.put("swap_sticks", true)
	await axis(JOY_AXIS_LEFT_Y, 1.0)
	await frames(15)
	await axis(JOY_AXIS_LEFT_Y, 0.0)
	await frames(2)
	ok(m.hud._scroll.get_global_rect().encloses(lit().get_global_rect()), "the lit row stays in sight", [m.hud._scroll.get_global_rect(), lit().get_global_rect()])
	var at := m.hud._scroll.scroll_vertical
	await axis(JOY_AXIS_RIGHT_Y, 1.0)
	await frames(4)
	await axis(JOY_AXIS_RIGHT_Y, 0.0)
	ok(m.hud._scroll.scroll_vertical > at, "the right stick reads on")
	Settings.put("swap_sticks", false)
	for id: String in Settings.ALL:
		ok(seen.has(Settings.ALL[id].label) != Settings.ALL[id].has("waits"), "a row for %s only if it does something" % id)
	m.queue_free()
	await frames(3)


func _prompts() -> void:
	var g := PadGlyph.of("interact")
	add_child(g)
	await press(JOY_BUTTON_LEFT_STICK)
	same(g.words(), "X", "the controller's button")
	Pad.give("interact", 103)
	same(g.words(), "LB + Y", "follows a new layout")
	await key(KEY_F9)
	same(g.words(), "E", "a key press shows the key")
	await axis(JOY_AXIS_LEFT_X, 0.2)
	same(g.words(), "E", "a drifting stick does not take it back")
	await axis(JOY_AXIS_LEFT_X, 0.0)
	await press(JOY_BUTTON_LEFT_STICK)
	same(g.words(), "LB + Y", "a button does")
	for a: String in GameData.pad:
		for pad: bool in [true, false]:
			Pad.using_pad = pad
			g.action_name = a
			g.refresh()
			ok(g.words() != "" and g.custom_minimum_size.x >= PadGlyph.HIGH, "a picture for " + a)
	Pad.using_pad = true
	g.queue_free()
	Settings.reset("Controller")


func _start() -> Main:
	var m := (load("res://scenes/main.tscn") as PackedScene).instantiate() as Main
	add_child(m)
	await frames(10)
	return m


func _menus() -> void:
	var m := await _start()
	# dodge on A: in a menu A still only chooses, and B still goes back
	Pad.give("dodge", 0)
	await press(JOY_BUTTON_START)
	same(m.hud.screen, "pause", "Menu opens")
	var rows := MenuFocus.buttons(m.hud._list)
	same(lit(), rows[0], "the first row is lit")
	await press(JOY_BUTTON_DPAD_UP)
	same(lit(), rows[-1], "the ends meet")
	await press(JOY_BUTTON_DPAD_DOWN)
	await press(JOY_BUTTON_DPAD_RIGHT)
	same(lit(), rows[0], "and sideways stays")
	lit().release_focus()
	await frames(2)
	same(lit(), rows[0], "a lost focus comes back")
	await press(JOY_BUTTON_DPAD_DOWN)
	await press(JOY_BUTTON_DPAD_DOWN)
	await press(JOY_BUTTON_A)
	same(m.hud.screen, "options", "A chooses, though it is the dodge button in play")
	await press(JOY_BUTTON_RIGHT_SHOULDER)
	ok(not m.hud._frame.visible and m.hud._shade.color.a == 0.0, "the picture is chosen by looking at it")
	await press(JOY_BUTTON_RIGHT_SHOULDER)
	ok(m.hud._frame.visible, "the edge marks show on the Interface page")
	await press(JOY_BUTTON_LEFT_SHOULDER)
	ok(not m.hud._frame.visible, "and only there")
	await press(JOY_BUTTON_B)
	same(m.hud.screen, "pause", "B goes back")
	same((lit() as Button).text, "Settings", "to the row it came from")
	await press(JOY_BUTTON_B)
	same(m.hud.screen, "", "and out")
	ok(not Pad.menu and not m.player.dodging(), "with nothing left over for play")
	# the D-pad opens the bag and also moves through it
	m.player.bag.add("mat_copper", 3)
	await press(JOY_BUTTON_DPAD_UP)
	rows = MenuFocus.buttons(m.hud._list)
	ok(m.hud.screen == "bag" and rows.size() > 2, "the bag has rows", rows.size())
	await press(JOY_BUTTON_DPAD_DOWN)
	await press(JOY_BUTTON_DPAD_UP)
	ok(m.hud.screen == "bag" and lit() == rows[0], "up moves up before it closes the bag")
	await press(JOY_BUTTON_DPAD_UP)
	same(m.hud.screen, "", "and closes it from the top row")
	await key(KEY_ESCAPE)
	same(m.hud.screen, "pause", "Esc opens")
	await key(KEY_DOWN)
	await key(KEY_DOWN)
	await key(KEY_SPACE)
	same(m.hud.screen, "options", "Space chooses and does not also go back")
	await key(KEY_ESCAPE)
	Pad.using_pad = true
	same(m.hud.screen, "", "Esc leaves")
	Pad.lost.emit()
	await frames(2)
	ok(m.hud.screen == "pause" and get_tree().paused, "a lost controller pauses the game")
	m.show_screen("")
	for size: int in [80, 140]:
		for safe: int in [0, 10]:
			Settings.put("hud_scale", size)
			Settings.put("safe_area", safe)
			for which: String in ["pause", "options", "bag", "journal"]:
				m.show_screen(which)
				await frames(4)
				var view := get_viewport().get_visible_rect()
				var inside := view.grow_individual(-view.size.x * safe / 100.0, -view.size.y * safe / 100.0, -view.size.x * safe / 100.0, -view.size.y * safe / 100.0).grow(2.0)
				ok(inside.encloses(m.hud._panel.get_global_rect()), "%s is inside the safe area at %d%%, %d%%" % [which, size, safe], [inside, m.hud._panel.get_global_rect()])
			m.show_screen("")
	Settings.reset("Interface")
	Settings.reset("Controller")
	m.queue_free()
	await frames(3)
	ok(not Pad.menu, "leaving the game leaves no menu behind")


func _remap_in_the_options() -> void:
	var m := await _start()
	m.show_screen("options")
	var page := m.hud._list.get_child(0) as SettingsPage
	same(Settings.PAGES[page.page], "Controller", "the controller comes first")
	await frames(2)
	var first := -1
	var rows := MenuFocus.buttons(page)
	for i in rows.size():
		if rows[i].has_node("Glyph") and first < 0:
			first = i
	same(rows.filter(func(b: Button) -> bool: return b.has_node("Glyph")).size(), GameData.pad.size() - 3, "every action that may move has a row")
	# the first is attack: give it A, the button that also chooses
	for take: Array in [[[JOY_BUTTON_A], "A"], [[JOY_BUTTON_RIGHT_SHOULDER], "RB"], [[JOY_BUTTON_B], "B"], [[JOY_BUTTON_START], "B"], [[JOY_BUTTON_BACK], "B"]]:
		MenuFocus.buttons(page)[first].grab_focus()
		await press(JOY_BUTTON_A)
		await get_tree().create_timer(0.4).timeout
		await press(take[0][0])
		same(Pad.label("attack"), take[1], "attack after pressing " + str(take[0]))
		ok(m.hud.screen == "options" and page.page == 0 and page._waiting == "", "and the press did nothing else")
		same(lit(), MenuFocus.buttons(page)[first], "the same row is lit")
	# LB held, then Y: not for what is held down, and the page says why; for anything else, yes
	var movable := GameData.pad.keys().filter(func(a: String) -> bool: return PadLayout.may_move(a, GameData.pad))
	for take: Array in [["attack", "B", GameData.pad.attack.label + " is held down, so it cannot share LB."], ["interact", "LB + Y", "%s is now LB + Y. %s moved to X." % [GameData.pad.interact.label, GameData.pad.build.label]]]:
		MenuFocus.buttons(page)[first + movable.find(take[0])].grab_focus()
		await press(JOY_BUTTON_A)
		await get_tree().create_timer(0.4).timeout
		Pad.button(4, true)
		Pad.button(3, true)
		Pad.button(3, false)
		Pad.button(4, false)
		await frames(2)
		same(Pad.label(take[0]), take[1], "LB and a button, for " + take[0])
		same(m.hud._notice.text, take[2], "and what came of it is written above")
	# nobody answers
	await press(JOY_BUTTON_A)
	await get_tree().create_timer(SettingsPage.PATIENCE + 1.0).timeout
	ok(page._waiting == "" and not Pad._listener.is_valid(), "it stops waiting by itself")
	# closed while it waits
	await press(JOY_BUTTON_A)
	await get_tree().create_timer(0.4).timeout
	m.show_screen("")
	await frames(3)
	Pad.button(5, true)
	same([Pad.label("attack"), Pad.label("interact")], ["B", "LB + Y"], "a closed page takes no press from play")
	ok(not Pad._listener.is_valid(), "and listens no more")
	Pad.button(5, false)
	Settings.reset("Controller")
	m.queue_free()
	await frames(3)


func _hold(button: JoyButton, down: bool) -> void:
	var e := InputEventJoypadButton.new()
	e.button_index = button
	e.pressed = down
	Input.parse_input_event(e)


## Into and out of everything with no hand on a keyboard, and always something lit where there is something to choose.
func _every_screen_by_controller() -> void:
	var m := await _start()
	await press(JOY_BUTTON_START)
	var names: Array = MenuFocus.buttons(m.hud._list).map(func(b: Button) -> String: return b.text)
	same(names, ["Return", "Save", "Settings", "Controls", "Play together", "Credits", "Start again", "Leave to title"], "the pause menu")
	for leads: Array in [[2, "options"], [3, "controls"], [4, "together"], [5, "credits"], [6, "again"]]:
		for i: int in leads[0]:
			await press(JOY_BUTTON_DPAD_DOWN)
		await press(JOY_BUTTON_A)
		same(m.hud.screen, leads[1], "A opens it")
		ok(m.hud.screen in ["controls", "credits"] or lit() != null, "with a row lit")
		await press(JOY_BUTTON_B)
		same([m.hud.screen, (lit() as Button).text], ["pause", names[leads[0]]], "B comes back to its row")
		while lit() != MenuFocus.buttons(m.hud._list)[0]:
			await press(JOY_BUTTON_DPAD_UP)
	# the controls and the credits have nothing to choose, so the D-pad reads on
	for which: String in ["controls", "credits"]:
		m.hud.open(which)
		await frames(3)
		ok(lit() == null, "no row in the " + which)
		_hold(JOY_BUTTON_DPAD_DOWN, true)
		await frames(60)
		_hold(JOY_BUTTON_DPAD_DOWN, false)
		await frames(2)
		var bar := m.hud._scroll.get_v_scroll_bar()
		ok(m.hud._scroll.scroll_vertical > 0 or bar.max_value <= bar.page, "the D-pad scrolls the " + which, m.hud._scroll.scroll_vertical)
	# a CC BY model is credited in the game itself: its name, its maker, its licence, and that it was changed
	var words := "\n".join(m.hud._list.get_children().map(func(l: Label) -> String: return l.text))
	for r: Dictionary in GameData.rows("models"):
		for part: Dictionary in Models._parts(r):
			for told: String in [part.name, part.maker, Models.LICENCES[part.licence]]:
				ok(told in words, "the credits name " + told)
	for told: String in ["Kenney", "cynicmusic", "Juan Linietsky", "The Cinzel Project Authors", "The Alegreya Sans Project Authors", "ENet", "Lee Salzman", "Permission is hereby granted"]:
		ok(told in words, "the credits name " + told)
	await press(JOY_BUTTON_START)
	same(m.hud.screen, "", "Menu leaves from any depth")
	# starting over asks first, and the safe answer is the one lit
	m.player.bag.add("mat_copper", 5)
	await press(JOY_BUTTON_START)
	await press(JOY_BUTTON_DPAD_UP)
	await press(JOY_BUTTON_DPAD_UP)
	await press(JOY_BUTTON_A)
	same([m.hud.screen, (lit() as Button).text], ["again", "Keep this journey"], "Start again asks")
	await press(JOY_BUTTON_A)
	ok(m.hud.screen == "pause" and m.player.bag.count_of("mat_copper") == 5, "A twice loses nothing")
	await press(JOY_BUTTON_A)
	await press(JOY_BUTTON_DPAD_DOWN)
	await press(JOY_BUTTON_A)
	ok(m.hud.screen == "" and m.player.bag.count_of("mat_copper") == 0, "and a second answer begins again")
	# using a thing in the bag leaves its row lit
	m.show_screen("bag")
	await frames(3)
	await press(JOY_BUTTON_DPAD_DOWN)
	await press(JOY_BUTTON_A)
	same([m.hud.screen, lit()], ["bag", MenuFocus.buttons(m.hud._list)[1]], "the row used is still lit")
	await press(JOY_BUTTON_B)
	m.player.bag.from_data([])
	m.show_screen("bag")
	await frames(3)
	ok(m.hud._legend.get_child_count() == 1, "an empty bag offers only Back", m.hud._legend.get_child_count())
	await press(JOY_BUTTON_B)
	same([m.hud.screen, get_tree().paused, Pad.menu], ["", false, false], "back in play")
	m.queue_free()
	await frames(3)


## One push of a stick is one step however shakily it is made; holding on goes on.
func _held_and_pushed() -> void:
	var m := await _start()
	m.show_screen("options")
	await frames(2)
	for v: float in [0.55, 0.7, 0.85, 1.0, 0.9, 1.0]: # all in one frame, then over several
		var e := InputEventJoypadMotion.new()
		e.axis = JOY_AXIS_LEFT_X
		e.axis_value = v
		Input.parse_input_event(e)
	await frames(2)
	await axis(JOY_AXIS_LEFT_X, 0.8)
	await axis(JOY_AXIS_LEFT_X, 1.0)
	same(Settings.value("look_speed"), 110, "one push, one step")
	await frames(90) # a second and a half
	var after: int = Settings.value("look_speed")
	ok(after >= 180 and after <= 250, "held, it goes on", after)
	await axis(JOY_AXIS_LEFT_X, 0.0)
	after = Settings.value("look_speed")
	await frames(60)
	same(Settings.value("look_speed"), after, "let go, it stops")
	var first := lit()
	await axis(JOY_AXIS_LEFT_Y, 0.8)
	await axis(JOY_AXIS_LEFT_Y, 1.0)
	same(lit(), MenuFocus.buttons(m.hud._list.get_child(0))[1], "one push down, one row")
	await axis(JOY_AXIS_LEFT_Y, 0.0)
	_hold(JOY_BUTTON_DPAD_DOWN, true)
	await frames(60)
	_hold(JOY_BUTTON_DPAD_DOWN, false)
	await frames(3)
	ok(MenuFocus.buttons(m.hud._list.get_child(0)).find(lit()) > 4 and lit() != first, "a held D-pad runs down the list")
	var row := lit().get_global_rect()
	ok(m.hud._scroll.get_global_rect().grow(1.0).encloses(row), "and the lit row is in sight", row)
	m.show_screen("")
	await frames(2)
	# the press that opens a screen is not a hold in it
	m.player.bag.add("mat_copper", 3)
	_hold(JOY_BUTTON_DPAD_UP, true)
	await frames(60)
	ok(m.hud.screen == "bag" and lit() == MenuFocus.buttons(m.hud._list)[0], "a long press opens the bag and does no more")
	_hold(JOY_BUTTON_DPAD_UP, false)
	await frames(2)
	m.show_screen("")
	# held on a switch or a list of names, it is still one step
	m.show_screen("options")
	var page := m.hud._list.get_child(0) as SettingsPage
	page.turn(1)
	await frames(3)
	same(Settings.value("preset"), "auto", "the graphics row to begin with")
	_hold(JOY_BUTTON_DPAD_RIGHT, true)
	await frames(90)
	_hold(JOY_BUTTON_DPAD_RIGHT, false)
	await frames(2)
	same(Settings.value("preset"), "performance", "a held D-pad moves the presets once")
	Settings.reset("Picture")
	# a held answer to "press a button" moves nothing
	page.turn(-1)
	await frames(2)
	var rows := MenuFocus.buttons(page)
	var at := rows.size() - 4
	rows[at].grab_focus()
	await press(JOY_BUTTON_A)
	await get_tree().create_timer(0.4).timeout
	_hold(JOY_BUTTON_DPAD_DOWN, true)
	await frames(60)
	_hold(JOY_BUTTON_DPAD_DOWN, false)
	await frames(2)
	same(lit(), MenuFocus.buttons(page)[at], "the row just given a button is still lit")
	m.show_screen("")
	Settings.reset("Controller")
	# far down a long bag, the thing just used stays in sight
	for i in 14:
		m.player.bag.stacks.append({"def": m.player.bag.stacks[0].def, "count": 1, "equipped": false})
	m.show_screen("bag")
	await frames(4)
	MenuFocus.buttons(m.hud._list)[-1].grab_focus() # up from the top row closes the bag
	await frames(2)
	await press(JOY_BUTTON_A)
	await frames(4)
	same([m.hud.screen, lit()], ["bag", MenuFocus.buttons(m.hud._list)[-1]], "the last row was used")
	ok(m.hud._scroll.get_global_rect().grow(1.0).encloses(lit().get_global_rect()), "and is in sight", lit().get_global_rect())
	# news of several lines does not push a menu off the screen
	for size: int in [100, 140]:
		Settings.put("hud_scale", size)
		m.hud.say("\n".join(GameData.story.words.lunch), 10.0)
		m.show_screen("options")
		await frames(4)
		var view := get_viewport().get_visible_rect()
		ok(view.grow_individual(-view.size.x * 0.05, -view.size.y * 0.05, -view.size.x * 0.05, -view.size.y * 0.05).grow(2.0).encloses(m.hud._panel.get_global_rect()), "a menu with news at %d%%" % size, m.hud._panel.get_global_rect())
		m.show_screen("")
	Settings.reset("Interface")
	m.queue_free()
	await frames(3)


func _two_controllers() -> void:
	var m := await _start()
	var told: Array[int] = [0]
	var hear := func() -> void: told[0] += 1
	Pad.lost.connect(hear)
	var e := InputEventJoypadButton.new()
	e.device = 1
	e.button_index = JOY_BUTTON_LEFT_STICK
	e.pressed = true
	Input.parse_input_event(e)
	await frames(2)
	same(Pad._device, 1, "the one being played with")
	Pad._device = 1
	Pad._on_connection(1, false)
	await frames(2)
	same([told[0], m.hud.screen, m.hud._notice.text], [1, "pause", Hud.LOST], "it going away pauses and says so")
	await frames(600)
	same(m.hud._notice.text, "The controller was lost. Turn it on again to carry on.", "for as long as it is away")
	ok(m.hud._panel.get_global_rect().encloses(m.hud._notice.get_global_rect()), "in the open screen, not under it")
	Pad._on_connection(1, true)
	await frames(2)
	same([Pad.missing, m.hud._notice.text, m.hud.screen], [false, "", "pause"], "back again, the game still waits for the player")
	await press(JOY_BUTTON_B)
	same([m.hud.screen, m.player.controls], ["", true], "who goes on with B")
	Pad.lost.disconnect(hear)
	m.queue_free()
	await frames(3)


func _the_deep_too() -> void:
	var d := (load("res://scenes/deep.tscn") as PackedScene).instantiate() as Main
	add_child(d)
	await frames(10)
	Pad.lost.emit()
	await frames(2)
	same([d.hud.screen, get_tree().paused], ["pause", true], "a lost controller pauses the deep as well")
	await press(JOY_BUTTON_DPAD_DOWN)
	await press(JOY_BUTTON_DPAD_DOWN)
	await press(JOY_BUTTON_DPAD_DOWN)
	await press(JOY_BUTTON_A)
	await press(JOY_BUTTON_B)
	await press(JOY_BUTTON_B)
	same([d.hud.screen, get_tree().paused, Pad.menu], ["", false, false], "and its menus work the same")
	ok(not d.hud._boss.is_visible_in_tree(), "no boss bar where there is no boss")
	d.queue_free()
	await frames(3)


func _words(n: Node, out: Array[Control]) -> void:
	if n is Control and not (n as Control).is_visible_in_tree():
		return
	if n is Label and (n as Label).text or n is Button:
		out.append(n)
	for c in n.get_children():
		_words(c, out)


## The real nodes, at every size a television shows them: large enough, inside the edge, and clear of one another.
func _reads_from_a_sofa() -> void:
	var m := await _start()
	m.set_process(false) # it would put the boss bar away again
	for id: String in ["mat_copper", "mat_coal", "mat_iron", "mat_stone"]:
		if GameData.item(id):
			m.player.bag.add(id, 12)
	Settings.put("show_speed", true)
	Perf._label.text = "60 fps   16.7 ms\nslowest 1% 100.0 ms\n600 of 600 late\ngraphics 100.0 ms\nscripts 100.0 ms\n1000 draws\npicture 100%"
	for size: int in [80, 100, 140, 1000 + 100, 1000 + 140]: # past a thousand, on a wide screen
		if size == 1100:
			await _screen(Vector2i(2580, 1080))
		for safe: int in [0, 5, 10]:
			Settings.put("hud_scale", size % 1000)
			Settings.put("safe_area", safe)
			m.hud.boss(m.boss)
			m.hud.say("\n".join(GameData.story.wife), 9.0)
			m.hud.prompt("Search the wheel ruts")
			m.hud.step(FirstLoop._card("gather", 3, "Gather flint", FirstLoop.data().FROM.mat_flint, FirstLoop.needs_of(FirstLoop.recipe(), Inventory.new())))
			m.player.progress.changed.emit()
			m.hud._worth_left = 6.0
			await frames(4)
			var what := "text %d%%, edge %d%%" % [size, safe]
			var view := get_viewport().get_visible_rect()
			var gap := view.size * safe / 100.0
			var inside := Rect2(gap, view.size - gap * 2.0).grow(4.0)
			var parts := {"health": m.hud._health, "objective": m.hud._card, "worth": m.hud._worth, "boss": m.hud._boss, "line": m.hud._line_plate, "hotbar": m.hud._slots, "speed": Perf._label}
			for a: String in ["objective", "worth"]: # put away while somebody speaks, for want of room: the largest text only
				if size % 1000 > 100 and (parts[a] as Control).modulate.a == 0.0:
					parts.erase(a)
			for a: String in parts:
				var box := (parts[a] as Control).get_global_rect()
				ok(inside.encloses(box), "%s: %s is inside the safe area" % [what, a], [inside, box])
				for b: String in parts:
					if a < b:
						ok(not box.intersects((parts[b] as Control).get_global_rect()), "%s: %s is clear of %s" % [what, a, b], [box, (parts[b] as Control).get_global_rect()])
			# the middle of the picture is the game's; somebody who asks for the largest text gives up some of it
			var middle := Rect2(view.size * Vector2(0.3, 0.3), view.size * Vector2(0.4, 0.3))
			if size % 1000 > 100:
				middle = Rect2(view.size * Vector2(0.35, 0.35), view.size * Vector2(0.3, 0.15))
			for a: String in parts:
				ok(not middle.intersects((parts[a] as Control).get_global_rect()), "%s: %s leaves the middle free" % [what, a], (parts[a] as Control).get_global_rect())
			for which: String in ["", "pause", "options", "controls", "credits", "again", "bag", "craft", "board", "journal"]:
				m.show_screen(which)
				await frames(2)
				var seen: Array[Control] = []
				_words(m.hud, seen)
				for w in seen:
					ok(w.get_theme_font_size("font_size") >= HudLayout.TEXT, "%s, %s: large enough" % [what, which], w)
				same([m.hud._page.visible, m.hud._shade.visible, Perf.visible], [which == "", which != "", which == ""], "%s, %s: only one of them shows" % [what, which])
			m.show_screen("")
			await frames(2)
	await _screen(Vector2i(1920, 1080))
	Settings.reset("Interface")
	Settings.reset("Picture")
	m.queue_free()
	await frames(3)


## Not a frame rate: what this machine's processor spends on the controller each frame.
func _cost() -> void:
	var from := Time.get_ticks_usec()
	for i in 2000:
		Pad._process(0.016)
		Pad.look_stick()
	var each := (Time.get_ticks_usec() - from) / 2000.0
	print("controller: %.1f us a frame" % each)
	ok(each < 500.0, "reading the controller stays under 0.5 ms", each)
