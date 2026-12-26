extends Node
## Playing together with nothing but a controller: this process is one console, driven by its buttons alone, and a second
## process is the friend. With a folder it also takes pictures (needs a screen or xvfb):
##   godot --fixed-fps 60 --path native-godot res://tests/net/page_tests.tscn -- shots=/absolute/folder

var _checks := 0
var _failed := 0
var _shots := ""
var _main: Main
var _bea: TestFriend

class TestFriend:
	extends RefCounted
	var pid := 0
	var folder := ""
	var line := PacketPeerStream.new()


func ok(good: bool, what: String, seen: Variant = "") -> void:
	_checks += 1
	if not good:
		_failed += 1
		print("  FAIL %s   %s" % [what, seen])


func same(got: Variant, want: Variant, what: String) -> void:
	ok(got == want, what, "got %s, want %s" % [got, want])


func frames(n: int) -> void:
	for i in n:
		await get_tree().process_frame


## A network keeps the wall clock's time, however fast this process runs.
func until(what: String, holds: Callable, patience := 15.0) -> bool:
	var end := Time.get_ticks_msec() + int(patience * 1000.0)
	while not holds.call():
		if Time.get_ticks_msec() > end:
			ok(false, what, [Net.State.keys()[Net.state] if "State" in Net else Net.state, title(), texts()])
			return false
		await get_tree().process_frame
		OS.delay_msec(4)
	ok(true, what)
	return true


func press(b: JoyButton, with := JOY_BUTTON_INVALID) -> void:
	var all: Array = [[b, true], [b, false]]
	if with != JOY_BUTTON_INVALID:
		all = [[with, true], [b, true], [b, false], [with, false]]
	for step: Array in all:
		var e := InputEventJoypadButton.new()
		e.button_index = step[0]
		e.pressed = step[1]
		e.pressure = 1.0 if step[1] else 0.0
		Input.parse_input_event(e)
		await frames(2)


func key(k: Key, letter := "") -> void:
	for down: bool in [true, false]:
		var e := InputEventKey.new()
		e.physical_keycode = k
		e.keycode = k
		e.unicode = letter.unicode_at(0) if letter else 0
		e.pressed = down
		Input.parse_input_event(e)
		await frames(2)


func lit() -> Button:
	return get_viewport().gui_get_focus_owner() as Button


func page() -> TogetherPage:
	for c in _main.hud._list.get_children():
		if c is TogetherPage:
			return c
	return null


func title() -> String:
	return _main.hud._title.text if _main else ""


func texts() -> Array:
	return page().get_children().filter(func(c: Node) -> bool: return "text" in c).map(func(c: Node) -> String: return c.text) if page() else []


func says(what: String) -> bool:
	return texts().any(func(t: String) -> bool: return t.contains(what))


## Finds a way with the D-pad from the lit button to one that begins with `words`, walks it, and presses A.
func choose(words: String) -> bool:
	if not await reach(words):
		return false
	await press(JOY_BUTTON_A)
	return true


func reach(words: String) -> bool:
	var ways := {JOY_BUTTON_DPAD_UP: "focus_neighbor_top", JOY_BUTTON_DPAD_DOWN: "focus_neighbor_bottom", JOY_BUTTON_DPAD_LEFT: "focus_neighbor_left", JOY_BUTTON_DPAD_RIGHT: "focus_neighbor_right"}
	var from := lit()
	if not from:
		ok(false, "something is lit on the way to " + words)
		return false
	var seen := {from: []}
	var next: Array[Button] = [from]
	while not next.is_empty():
		var b: Button = next.pop_front()
		if b.text == words or words.length() > 1 and b.text.begins_with(words):
			for way: JoyButton in seen[b]:
				await press(way)
			if lit() != b:
				ok(false, "the D-pad arrives at " + words, lit())
			return lit() == b
		for way: JoyButton in ways:
			var to := b.get_node_or_null(b.get(ways[way])) as Button
			if to and not seen.has(to):
				seen[to] = seen[b] + [way]
				next.append(to)
	ok(false, "the D-pad can reach " + words, seen.keys().map(func(b: Button) -> String: return b.text))
	return false


## Letters of the board as they are printed on it; spaces with Y.
func spell(word: String) -> void:
	for c in word:
		if c == " ":
			await press(JOY_BUTTON_Y)
		else:
			await choose(c)


func written() -> String:
	return page()._board.text if page() and page()._board else "(no board)"


func friend(what: Array) -> Variant:
	_bea.line.put_var(what)
	return await answered(what)


## What the friend says to it. Our own clock outruns the real one meanwhile: whatever has to follow at once goes before this.
func answered(what: Array) -> Variant:
	var end := Time.get_ticks_msec() + 15000
	while Time.get_ticks_msec() < end:
		(_bea.line.stream_peer as StreamPeerTCP).poll()
		if _bea.line.get_available_packet_count() > 0:
			return _bea.line.get_var()
		await get_tree().process_frame
		OS.delay_msec(2)
	ok(false, "the friend answers", what)
	return null


func friend_until(what: String, holds: Callable) -> void:
	var end := Time.get_ticks_msec() + 15000
	var s: Variant = await friend(["see"])
	while not (s is Dictionary and holds.call(s)) and Time.get_ticks_msec() < end:
		s = await friend(["see"])
	ok(s is Dictionary and holds.call(s), what)


func shot(name_: String) -> void:
	if _shots:
		RenderingServer.render_loop_enabled = true
		await frames(6)
		await RenderingServer.frame_post_draw
		get_viewport().get_texture().get_image().save_png(_shots.path_join(name_ + ".png"))
		RenderingServer.render_loop_enabled = false


func _ready() -> void:
	process_mode = Node.PROCESS_MODE_ALWAYS
	for a in OS.get_cmdline_user_args():
		if a.begins_with("shots="):
			_shots = a.trim_prefix("shots=")
			# only what is kept is drawn: without a graphics card everything else takes minutes. Needs --fixed-fps 60.
			RenderingServer.render_loop_enabled = false
	Main.saving = false
	# with no screen the window is square, and everything fits a square
	get_window().size = Vector2i(1280, 720)
	Settings.file = "user://page_test_%d.json" % OS.get_process_id()
	Settings.read()
	Net.file = "user://page_test_%d.cfg" % OS.get_process_id()
	Net.my_name = "Player"
	Net.port = 41000 + (OS.get_process_id() * 7) % 7000
	Net.find_port = Net.port + 1
	_main = (load("res://scenes/main.tscn") as PackedScene).instantiate()
	add_child(_main)
	await frames(10)
	_main.player.progress.live("bell") # rung already: its one line would take the place of the news looked for below
	await _friend_starts()
	for part: Callable in [_name, _open, _friend_comes, _write, _read, _with_a_keyboard, _behind_a_menu, _send_away, _join, _fits, _off]:
		await part.call()
		print("%s %s" % ["FAIL" if _failed else "ok  ", part.get_method()])
		if _failed: # what follows stands on what came before
			break
	Net.leave()
	_bea.line.stream_peer.disconnect_from_host()
	OS.delay_msec(300)
	if OS.is_process_running(_bea.pid):
		OS.kill(_bea.pid)
	for f in DirAccess.get_files_at(_bea.folder) if DirAccess.dir_exists_absolute(_bea.folder) else PackedStringArray():
		DirAccess.remove_absolute(_bea.folder.path_join(f))
	for f: String in [_bea.folder, _bea.folder + ".cfg", Net.file, Settings.file]:
		if FileAccess.file_exists(f) or DirAccess.dir_exists_absolute(f):
			DirAccess.remove_absolute(f)
	print("RESULT %s: %d checks, %d failed" % ["FAIL" if _failed else "PASS", _checks, _failed])
	get_tree().quit(1 if _failed else 0)


func _friend_starts() -> void:
	var server := TCPServer.new()
	server.listen(0, "127.0.0.1")
	_bea = TestFriend.new()
	_bea.folder = "user://page_test_%d_bea" % OS.get_process_id()
	_bea.pid = OS.create_process(OS.get_executable_path(), ["--headless", "--path", ProjectSettings.globalize_path("res://"), "res://tests/net/net_tests.tscn", "--",
		"console", "name=Bea", "folder=" + _bea.folder, "port=%d" % Net.port, "find=%d" % Net.find_port, "line=%d" % server.get_local_port()])
	await until("the friend's console starts", server.is_connection_available, 60.0)
	_bea.line.input_buffer_max_size = 1 << 22
	_bea.line.output_buffer_max_size = 1 << 16
	_bea.line.stream_peer = server.take_connection()


func _name() -> void:
	await press(JOY_BUTTON_DPAD_UP, JOY_BUTTON_LEFT_SHOULDER)
	same([_main.hud.screen, title()], ["together", "Play together"], "LB + D-pad up, alone: the page to find friends")
	await press(JOY_BUTTON_B)
	same(_main.hud.screen, "", "B goes back to the game")
	await press(JOY_BUTTON_START)
	await choose("Play together")
	same(title(), "Play together", "it is in the pause menu too")
	await shot("1_alone")
	await choose("Your name")
	same([title(), written()], ["Your name", "Player"], "a board with the name on it")
	for i in 6:
		await press(JOY_BUTTON_X)
	same(written(), "", "X takes letters away")
	await spell("A")
	await spell("sh")
	same(written(), "Ash", "a name begins with a capital and goes on without")
	await shot("2_name")
	await press(JOY_BUTTON_START)
	same([title(), Net.my_name], ["Play together", "Ash"], "Menu keeps it")


func _open() -> void:
	ok(get_tree().paused, "alone, the world waits")
	await choose("Open my world")
	same(Net.state, Net.HOST, "open")
	ok(Net.code.length() == 6 and texts().has(Net.code) and says("Give this code to your friends") and says("Here: Ash"), "and the page says so, with the code to give away", texts())
	ok(get_tree().paused, "with nobody in it yet, it still waits")
	# two at the door: the first gives up, and the thumb already on its way must not let the second one in
	Net.asking = {50: {"name": "Xan", "key": "x", "seconds": 0.0}, 51: {"name": "Yve", "key": "y", "seconds": 0.0}}
	Net.changed.emit()
	await reach("Let Xan in")
	Net.asking.erase(50)
	Net.changed.emit()
	await frames(2)
	same(lit().text, "Not now", "nobody is let in unread")
	Net.asking.clear()
	Net.changed.emit()
	await choose("Advanced")
	await choose("Connection details")
	ok(says("Ports: UDP"), "the details are two presses away", texts())
	await press(JOY_BUTTON_B)
	same(title(), "Advanced", "B comes back")
	await press(JOY_BUTTON_B)
	same(title(), "Play together", "step by step")


func _friend_comes() -> void:
	await friend(["join", "127.0.0.1"])
	await until("a friend knocks, and the page asks", func() -> bool: return says("Bea wants to join"))
	ok(get_tree().paused and Net.roster.size() == 1, "nobody is in yet")
	await shot("3_knock")
	await choose("Advanced")
	await frames(2)
	same([title(), _main.hud._notice.text], ["Advanced", "Bea wants to join"], "and it is still said a page further in")
	await press(JOY_BUTTON_B)
	await choose("Let Bea in")
	await until("a friend comes in and the page says so", func() -> bool: return says("Here: Ash, Bea"))
	ok(not get_tree().paused, "from then on the world does not wait for us")
	await friend(["stand", Vector3(0.6, 0.1, 18.5), Vector3.BACK])
	await shot("3_open")
	await press(JOY_BUTTON_B)
	same(_main.hud.screen, "pause", "back to the menu it was opened from")
	same(lit().text, "Play together", "on that row")
	same(title(), "The world goes on", "which is honest about time")
	await press(JOY_BUTTON_B)
	same(_main.hud.screen, "", "and out")
	await until("the friend's health is on the screen", func() -> bool: return _main.hud._party_rows.get_child_count() == 1)


func _write() -> void:
	await press(JOY_BUTTON_DPAD_UP, JOY_BUTTON_LEFT_SHOULDER)
	same([_main.hud.screen, title()], ["talk", "Write to friends"], "with friends here it is the page to write on")
	await choose("Write a message")
	await spell("G")
	await spell("o left")
	await press(JOY_BUTTON_RIGHT_SHOULDER)
	await press(JOY_BUTTON_LEFT_SHOULDER)
	await spell("!")
	same(written(), "Go left!", "words, a space and a sign")
	await shot("4_writing")
	await press(JOY_BUTTON_B)
	same([_main.hud.screen, title()], ["talk", "Write to friends"], "B leaves the board, not the page")
	await choose("Write a message")
	await spell("G")
	await spell("o")
	await press(JOY_BUTTON_START)
	same([_main.hud.screen, _main.player.controls], ["", true], "sent, and straight back to the fight")
	await friend_until("the friend reads it", func(d: Dictionary) -> bool: return d.shown.has("Ash: Go"))
	await press(JOY_BUTTON_DPAD_UP, JOY_BUTTON_LEFT_SHOULDER)
	await choose("Come to me.")
	same(_main.hud.screen, "", "a ready phrase is two presses")
	await friend_until("and arrives", func(d: Dictionary) -> bool: return d.shown.has("Ash: Come to me."))


func _read() -> void:
	var shown := func() -> Array: return _main.hud._chat.get_children().map(func(c: Node) -> String: return c.get_meta("words"))
	await friend(["write", "On my way. Is that Cookie's ring behind the second house?"])
	await until("an answer is on the screen", func() -> bool: return shown.call().has("Bea: On my way. Is that Cookie's ring behind the second house?"))
	same(_main.hud.screen, "", "without anything opening over the game")
	await frames(4)
	var log_: Rect2 = _main.hud._chat.get_global_rect()
	ok(not log_.intersects(_main.hud._slots.get_global_rect()) and not log_.intersects(_main.hud._left.get_global_rect()), "clear of the hotbar and of what stands above", [log_, _main.hud._slots.get_global_rect()])
	await shot("5_chat")
	await press(JOY_BUTTON_DPAD_UP, JOY_BUTTON_LEFT_SHOULDER)
	ok(says("Bea: On my way."), "and stays on the page to read again", texts())
	await shot("6_talk")
	await press(JOY_BUTTON_B)


func _with_a_keyboard() -> void:
	await key(KEY_ENTER)
	same(_main.hud.screen, "talk", "Enter opens it from a keyboard")
	await key(KEY_ENTER)
	ok(page() and page()._board, "and chooses", title())
	# I is the bag, L the journal, B the build and Space the dodge: on the board they are letters
	for c in "i lbe":
		await key(OS.find_keycode_from_string(c.to_upper()) if c != " " else KEY_SPACE, c)
	same([_main.hud.screen, written()], ["talk", "i lbe"], "keys only type")
	await key(KEY_BACKSPACE)
	same(written(), "i lb", "Backspace takes away")
	await key(KEY_ENTER)
	same(_main.hud.screen, "", "Enter sends, and does not open the page again")
	await frames(10)
	same(_main.hud.screen, "", "nor a moment later")
	await friend_until("the friend reads that too", func(d: Dictionary) -> bool: return d.shown.has("Ash: i lb"))
	await key(KEY_ENTER)
	await key(KEY_ENTER)
	await key(KEY_ESCAPE)
	same([_main.hud.screen, title(), page()._board], ["talk", "Write to friends", null], "Esc leaves the board")
	await key(KEY_ESCAPE)
	same(_main.hud.screen, "", "and then the page")
	await press(JOY_BUTTON_LEFT_STICK)


## Friends write, go and come back while a screen is open here.
func _behind_a_menu() -> void:
	await press(JOY_BUTTON_DPAD_UP)
	same(_main.hud.screen, "bag", "in the pack")
	await friend(["write", "Help, behind the mill!"])
	var newest := func() -> Control: return _main.hud._chat.get_children().back() as Control
	await until("a friend calls meanwhile", func() -> bool: return newest.call() and newest.call().get_meta("words") == "Bea: Help, behind the mill!")
	var left: float = newest.call().get_meta("left")
	await frames(20)
	same(newest.call().get_meta("left"), left, "the line waits until it can be read")
	await press(JOY_BUTTON_B)
	await press(JOY_BUTTON_DPAD_UP, JOY_BUTTON_LEFT_SHOULDER)
	await reach("I must go")
	await frames(6)
	await friend(["write", "Where are you?"])
	await until("another line comes while we choose", func() -> bool: return says("Where are you?"))
	await frames(6)
	ok(lit().text.begins_with("I must go") and _main.hud._scroll.get_global_rect().grow(2.0).encloses(lit().get_global_rect()), "the lit row is the same, and in sight", [lit().text, lit().get_global_rect(), _main.hud._scroll.get_global_rect()])
	_bea.line.put_var(["leave"])
	await until("the friend goes", func() -> bool: return says("Nobody is here"))
	ok(lit().text.begins_with("Play together"), "and the way to find friends comes under the thumb", lit().text)
	await press(JOY_BUTTON_A)
	same(title(), "Write to friends", "a press that was meant for the row before it does nothing")
	await answered(["leave"])
	await get_tree().create_timer(0.5).timeout # as long as somebody takes to read it
	await choose("Play together")
	same(title(), "Play together", "from there to the page to find friends")
	await press(JOY_BUTTON_B)
	same(_main.hud.screen, "", "and B leads out of it")
	await press(JOY_BUTTON_START)
	same([title(), get_tree().paused], ["Paused", true], "alone, the menu stops the world")
	await friend(["join", "127.0.0.1"])
	await until("whoever left has to ask again, and the menu says so", func() -> bool: return _main.hud._notice.text == "Bea wants to join")
	await press(JOY_BUTTON_B)
	ok(_main.hud._door.is_visible_in_tree() and _main.hud.screen == "", "and so does the game itself")
	await shot("7_door")
	await press(JOY_BUTTON_START)
	same([_main.hud.screen, lit().text], ["together", "Let Bea in"], "Menu leads straight to the answer")
	await press(JOY_BUTTON_A)
	same([_main.hud.screen, Net.roster.size(), _main.hud._door.visible], ["", 2, false], "one press, and back to the game")
	await friend(["aside", true])
	await until("their console goes to its home screen", func() -> bool: return Net.roster.size() == 1)
	await press(JOY_BUTTON_START)
	same([title(), get_tree().paused], ["Paused", true], "and the world waits again")
	await friend(["aside", false])
	await until("back by themselves: it goes on, and the menu says so", func() -> bool: return title() == "The world goes on" and not get_tree().paused)
	await frames(2)
	ok(_main.hud._notice.text == "Bea joined the world.", "with the news", _main.hud._notice.text)
	await until("and they are drawn", func() -> bool: return _main.hud._party_rows.get_child_count() == 1)
	await press(JOY_BUTTON_B)


func _send_away() -> void:
	await press(JOY_BUTTON_START)
	await choose("Play together")
	await choose("Send Bea away")
	ok(Net.roster.size() == 2 and lit().text.begins_with("Press again"), "one press asks", lit().text)
	await press(JOY_BUTTON_A)
	ok(says("Here: Ash") and Net.roster.size() == 1, "a second one does it", texts())
	same(lit().text, "Write to friends", "and one press too many closes nothing")
	await friend_until("they are told why, and do not knock again", func(d: Dictionary) -> bool: return d.state == Net.ALONE and d.said.has("The host has asked you to leave."))
	ok(get_tree().paused, "alone again, it waits again")
	await choose("Close my world")
	same(Net.state, Net.ALONE, "and the world closes")
	ok(get_tree().paused, "a menu alone stops the world again")


func _join() -> void:
	await friend(["open"])
	await until("the friend's world is found", func() -> bool: return says("Bea's Realm"))
	await shot("7_found")
	await choose("Bea's Realm")
	await until("one press knocks", func() -> bool: return says("Waiting for the host to let you in..."))
	await _is_let_in("and there we stand")
	await _go_back()
	var code: String = (await friend(["see"])).code
	await choose("Enter world code")
	ok(page()._board._shown.text.begins_with("Six letters and numbers"), "a word on what a code is", page()._board._shown.text)
	ok(_reads(), "to be read there", page()._board._shown.lines_skipped)
	await shot("8_code")
	await spell(code)
	same(written(), code, "every letter of it is on the board")
	await choose("Join")
	await _is_let_in("a code joins as well")
	await _go_back()
	await choose("Advanced")
	await choose("Join by address")
	ok(written().begins_with("127.0.0.1") or written().contains("."), "the address it had is offered", written())
	while written() not in ["", "(no board)"]:
		await press(JOY_BUTTON_X)
	await spell("127.0.0.1")
	same(written(), "127.0.0.1", "numbers and dots")
	await shot("8_address")
	await choose("Join")
	await _is_let_in("and an address")


## Whether what stands on the board's plate is drawn, and not only there.
func _reads() -> bool:
	var plate := page()._board._shown
	return plate.lines_skipped < plate.get_line_count()


func _is_let_in(what: String) -> void:
	await friend_until("the friend is asked", func(d: Dictionary) -> bool: return d.asking == ["Ash"])
	await friend(["allow", true])
	await until(what, func() -> bool: return _main.coop.arrived and _main.hud.screen == "")


func _go_back() -> void:
	await press(JOY_BUTTON_START)
	await choose("Play together")
	ok(says("You are in Bea's Realm"), "the page says whose world it is", texts())
	await choose("Go back to my own world")
	await until("and one leaves it", func() -> bool: return Net.state == Net.ALONE and not _main.coop.visiting)
	await until("the world is found again", func() -> bool: return says("Bea's Realm")) # the rows stand still from then on


func _fits() -> void:
	for size: int in [80, 140]:
		for safe: int in [0, 10]:
			Settings.put("hud_scale", size)
			Settings.put("safe_area", safe)
			for view: String in ["main", "talk", "write", "name", "code", "advanced", "address", "details"]:
				_main.show_screen("together")
				page().go(view)
				await frames(4)
				var screen := get_viewport().get_visible_rect()
				var edge := screen.size * safe / 100.0
				var inside := screen.grow_individual(-edge.x, -edge.y, -edge.x, -edge.y).grow(2.0)
				var what := "%s at %d%%, edge %d%%" % [view, size, safe]
				ok(inside.encloses(_main.hud._panel.get_global_rect()), what + ": the page is inside", [inside, _main.hud._panel.get_global_rect()])
				var wide: Rect2 = _main.hud._scroll.get_global_rect().grow(1.0)
				if view in ["write", "name", "code", "address"]:
					ok(_main.hud._list.size.y <= _main.hud._scroll.size.y + 1.0, what + ": every letter is in sight", [_main.hud._list.size.y, _main.hud._scroll.size.y])
				if view == "write":
					var board: PadBoard = page()._board
					var tall: float = _main.hud._list.size.y
					for c in "a long line about the hill behind the second house, where the copper lies, and who is to dig it first ".repeat(2):
						board.type(c)
					await frames(3)
					ok(board.text.length() == Net.TEXT_MAX and is_equal_approx(_main.hud._list.size.y, tall), what + ": the longest line moves nothing", [board.text.length(), tall, _main.hud._list.size.y])
				for b: Button in _main.hud._list.find_children("*", "Button", true, false):
					var r := b.get_global_rect()
					if r.position.x < wide.position.x or r.end.x > wide.end.x:
						ok(false, what + ": a button is cut off at the side: " + b.text, [wide, r])
						break
				if size == 140 and safe == 10 and view in ["write", "main"]:
					await shot("9_largest_" + view)
			_main.show_screen("")
			await frames(4)
			var log_: Rect2 = _main.hud._chat.get_global_rect()
			ok(not log_.intersects(_main.hud._slots.get_global_rect()), "chat clear of the hotbar at %d%%, %d%%" % [size, safe], log_)
	Settings.reset("Interface")


func _off() -> void:
	Settings.put("text_chat", false)
	var had: int = Net.lines.size()
	await friend(["write", "Can you read this?"])
	OS.delay_msec(300)
	await frames(10)
	same(Net.lines.size(), had, "written messages switched off: nothing is read")
	ok(Net.write_line("hello") != "", "nor sent, and it says why", Net.write_line("hello"))
	Settings.reset("Play together")
