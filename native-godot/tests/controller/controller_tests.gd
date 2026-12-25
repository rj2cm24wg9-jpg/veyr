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


func lit() -> Control:
	return get_viewport().gui_get_focus_owner()


func _ready() -> void:
	Main.saving = false
	Engine.max_fps = 0
	Settings.file = "user://test_controller_%d.json" % OS.get_process_id()
	Settings.read()
	Settings.changed.emit("buttons")
	await frames(2)
	_layouts()
	_kept_layouts()
	_curves()
	_fits_a_television()
	await _sticks_and_triggers()
	await _prompts()
	await _menus()
	await _remap_in_the_options()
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
			if next.is_empty() == may:
				bad += 1
			elif may and (next[a] != code or next.values().size() != t.size() or PadLayout.codes(t, PadLayout.changes(t, next)) != next):
				bad += 1
	same(bad, 0, "every trade is allowed or refused rightly, and is the same when read back")
	ok(Pad.give("ember", 0), "an action leaves the LB layer")
	same([Pad.label("ember"), Pad.label("lock")], ["A", "LB + X"], "and target lock takes its place there")
	Settings.reset("Controller")
	same(Pad.label("ember"), "LB + X", "the page's reset puts it back")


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
	ok(m.hud._frame.visible, "the edge marks show on the Screen page")
	await press(JOY_BUTTON_LEFT_SHOULDER)
	ok(not m.hud._frame.visible, "and only there")
	await press(JOY_BUTTON_B)
	same(m.hud.screen, "pause", "B goes back")
	same((lit() as Button).text, "Options", "to the row it came from")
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
	Settings.reset("Screen")
	Settings.reset("Controller")
	m.queue_free()
	await frames(3)
	ok(not Pad.menu, "leaving the game leaves no menu behind")


func _remap_in_the_options() -> void:
	var m := await _start()
	m.show_screen("options")
	var page := m.hud._list.get_child(0) as SettingsPage
	page.turn(2)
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
		ok(m.hud.screen == "options" and page.page == 2 and page._waiting == "", "and the press did nothing else")
		same(lit(), MenuFocus.buttons(page)[first], "the same row is lit")
	# LB held, then Y
	await press(JOY_BUTTON_A)
	await get_tree().create_timer(0.4).timeout
	Pad.button(4, true)
	Pad.button(3, true)
	Pad.button(3, false)
	Pad.button(4, false)
	same(Pad.label("attack"), "LB + Y", "LB and a button")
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
	same(Pad.label("attack"), "LB + Y", "a closed page takes no press from play")
	ok(not Pad._listener.is_valid(), "and listens no more")
	Pad.button(5, false)
	Settings.reset("Controller")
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
