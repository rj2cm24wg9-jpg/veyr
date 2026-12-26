extends RoughBase
## The evening of TOGETHER.md, "Two-console test", played on whole games by nothing but controller events, on both sides at
## once, and what the two televisions say meanwhile. With no argument: a short check of what was found here and cured.
##   godot --headless --path native-godot res://tests/rough/pad_rough.tscn -- evening [net=busy] [new]

const NETS := {"good": [2, 3, 0.0, 0, 0.0], "busy": [6, 15, 0.01, 120, 0.5], "poor": [20, 40, 0.04, 400, 0.3]}


## A console somebody plays with a controller in their hands, and that tells what its television shows.
class PadConsole:
	extends RoughConsole

	var pace := 3 ## frames a button is down, and frames before the next one
	var _steps: Array = []
	var _busy := false
	var _wrong: Array[String] = []
	var _now := {} ## words on the television now -> since when
	var _past: Array = [] ## [words, from, to]
	var _tick := 0
	var _begun := 0
	var _door := 0
	var _tells := Callable()

	func begin(args: Dictionary) -> void:
		Engine.max_fps = 60
		get_window().size = Vector2i(1280, 720)
		SaveGame.folder = args.folder
		Settings.file = args.folder + ".json"
		Settings.read()
		Net.file = args.folder + ".cfg"
		Net.my_name = str(args.name) if args.has("named") else "Wanderer" # "named": step 3 is done
		Net.read()
		Net.port = int(args.port)
		Net.find_port = int(args.find)
		_door = int(args.get("door", 0))
		_shots = args.get("shots", "")
		if _shots:
			RenderingServer.render_loop_enabled = false
		Main.saving = true
		_begun = Time.get_ticks_msec()
		Net.said.connect(func(t: String) -> void: said.append(t))
		main = (load("res://scenes/main.tscn") as PackedScene).instantiate()
		add_child(main)
		if args.has("knife") and main.player.bag.count_of("wpn_stone_knife") == 0: # somebody who has done Tanic's first notice
			var bag := main.player.bag
			bag.add("wpn_stone_knife", 1)
			bag.equip(bag.stacks.size() - 1)
		process_mode = Node.PROCESS_MODE_ALWAYS
		process_physics_priority = 100
		_tcp.connect_to_host("127.0.0.1", int(args.line))
		_line.stream_peer = _tcp
		_line.input_buffer_max_size = 1 << 22
		_line.output_buffer_max_size = 1 << 22

	func _process(dt: float) -> void:
		super(dt)
		if _door and Net.finder.answer.is_valid() and Net.finder.answer != _tells: # whoever finds us comes over the rough network
			var plain := Net.finder.answer
			_tells = func() -> Dictionary:
				var d: Dictionary = plain.call()
				d.port = _door
				return d
			Net.finder.answer = _tells
		_tick += 1
		if _tick % 2 == 0:
			_watch()

	# -------------------------------------------------------------- the controller

	## Things to do one after another, each [what, ...]: see the functions that begin with do_.
	func play(steps: Array) -> void:
		_steps.append_array(steps)
		if not _busy:
			_go()

	## Whether all of it is done, and what could not be.
	func played() -> Array:
		var out := [not _busy and _steps.is_empty(), _wrong.duplicate()]
		_wrong.clear()
		return out

	func _go() -> void:
		_busy = true
		while not _steps.is_empty():
			var s: Array = _steps.pop_front()
			await Callable(self, "do_" + str(s[0])).callv(s.slice(1))
		_busy = false

	func do_frames(n: int) -> void:
		for i in n:
			await get_tree().process_frame

	func _button(b: int, down: bool) -> void:
		var e := InputEventJoypadButton.new()
		e.button_index = b as JoyButton
		e.pressed = down
		e.pressure = 1.0 if down else 0.0
		Input.parse_input_event(e)

	func _axis(a: int, v: float) -> void:
		var e := InputEventJoypadMotion.new()
		e.axis = a as JoyAxis
		e.axis_value = v
		Input.parse_input_event(e)

	func do_press(b: int, with := -1) -> void:
		await get_tree().process_frame
		if with >= 0:
			_button(with, true)
			await do_frames(pace)
		_button(b, true)
		await do_frames(pace)
		_button(b, false)
		await do_frames(pace)
		if with >= 0:
			_button(with, false)
			await do_frames(pace)

	## A thumb that presses twice in one go, and how long that took it.
	func do_twice(b: int) -> void:
		for i in 2:
			await get_tree().process_frame
			_button(b, true)
			await do_frames(2)
			_button(b, false)
			if i == 0:
				apart = Time.get_ticks_msec()
				await do_frames(2)
		apart = Time.get_ticks_msec() - apart
		await do_frames(3)

	var apart := 0

	func took() -> int:
		return apart

	func do_down(b: int) -> void:
		await get_tree().process_frame
		_button(b, true)

	func do_up(b: int) -> void:
		await get_tree().process_frame
		_button(b, false)

	func do_axis(a: int, v: float) -> void:
		await get_tree().process_frame
		_axis(a, v)

	func _lit() -> Button:
		return get_viewport().gui_get_focus_owner() as Button

	## Walks with the D-pad from the lit row to one that begins with these words.
	func do_reach(words: String) -> void:
		var from := _lit()
		if not from:
			_wrong.append("nothing is lit on the way to '%s'" % words)
			return
		var ways := {JOY_BUTTON_DPAD_UP: "focus_neighbor_top", JOY_BUTTON_DPAD_DOWN: "focus_neighbor_bottom", JOY_BUTTON_DPAD_LEFT: "focus_neighbor_left", JOY_BUTTON_DPAD_RIGHT: "focus_neighbor_right"}
		var seen := {from: []}
		var next: Array[Button] = [from]
		while not next.is_empty():
			var b: Button = next.pop_front()
			if b.text == words or words.length() > 1 and b.text.begins_with(words):
				for w: int in seen[b]:
					await do_press(w)
				var there := _lit() # another one with the same words, if the page was drawn anew meanwhile
				if not there or there.text != words and not there.text.begins_with(words):
					_wrong.append("the D-pad did not arrive at '%s' but at '%s'" % [words, there.text if there else "nothing"])
				return
			for w: int in ways:
				var to := b.get_node_or_null(b.get(ways[w])) as Button
				if to and not seen.has(to):
					seen[to] = seen[b] + [w]
					next.append(to)
		_wrong.append("no way with the D-pad to '%s' from '%s', only to %s" % [words, from.text, " ".join(seen.keys().map(func(b: Button) -> String: return b.text)).left(120)])

	func do_choose(words: String) -> void:
		var had := _wrong.size()
		await do_reach(words)
		if _wrong.size() == had:
			await do_press(JOY_BUTTON_A)

	## On the letter board, with Y for a space, as printed on it.
	func do_spell(word: String) -> void:
		for c in word:
			if c == " ":
				await do_press(JOY_BUTTON_Y)
			else:
				await do_choose(c)

	func _steer(d: Vector3, walk := true) -> void:
		var yaw := main.player.yaw.rotation.y
		var off := wrapf(atan2(-d.x, -d.z) - yaw, -PI, PI)
		_axis(JOY_AXIS_RIGHT_X, clampf(-off * 2.5, -1.0, 1.0) if absf(off) > 0.05 else 0.0)
		var local := d.normalized().rotated(Vector3.UP, -yaw) if walk else Vector3.ZERO
		_axis(JOY_AXIS_LEFT_X, local.x)
		_axis(JOY_AXIS_LEFT_Y, local.z)

	func _let_go() -> void:
		for a: int in [JOY_AXIS_LEFT_X, JOY_AXIS_LEFT_Y, JOY_AXIS_RIGHT_X, JOY_AXIS_RIGHT_Y]:
			_axis(a, 0.0)

	func do_walk(to: Vector3, near := 1.0, seconds := 40.0, sprint := false) -> void:
		var end := Time.get_ticks_msec() + int(seconds * 1000.0)
		var ran := false
		while Time.get_ticks_msec() < end:
			await get_tree().process_frame
			var d := (to - main.player.global_position) * Vector3(1, 0, 1)
			if d.length() < near:
				_let_go()
				return
			_steer(d)
			if sprint and not ran:
				ran = true
				_button(JOY_BUTTON_LEFT_STICK, true)
				await do_frames(3)
				_button(JOY_BUTTON_LEFT_STICK, false)
		_let_go()
		_wrong.append("did not get to %s, but to %s" % [to, main.player.global_position])

	func do_face(to: Vector3, seconds := 3.0) -> void:
		var end := Time.get_ticks_msec() + int(seconds * 1000.0)
		while Time.get_ticks_msec() < end:
			await get_tree().process_frame
			var d := (to - main.player.global_position) * Vector3(1, 0, 1)
			if absf(wrapf(atan2(-d.x, -d.z) - main.player.yaw.rotation.y, -PI, PI)) < 0.06:
				break
			_steer(d, false)
		_let_go()

	## Goes for the foe with this number (or the nearest) with the stick and RT until it is down.
	func do_fight(seconds: float, n := 0, heal_at := 40.0) -> void:
		var end := Time.get_ticks_msec() + int(seconds * 1000.0)
		var rt := 0
		while Time.get_ticks_msec() < end:
			await get_tree().process_frame
			var f: SliceFoe = null
			for k: int in main.coop.foes:
				var o: SliceFoe = main.coop.foes[k]
				if is_instance_valid(o) and o.alive() and (n == 0 or n == k) and (f == null or o.global_position.distance_to(main.player.global_position) < f.global_position.distance_to(main.player.global_position)):
					f = o
			if f == null or main.player.hp <= 0.0:
				break
			var d := (f.global_position - main.player.global_position) * Vector3(1, 0, 1)
			_steer(d, d.length() > 1.5 + f.radius)
			rt += 1
			if d.length() < 2.0 + f.radius:
				_axis(JOY_AXIS_TRIGGER_RIGHT, 1.0 if rt % 12 < 6 else 0.0)
			if main.player.hp < heal_at and rt % 60 == 0:
				await do_press(JOY_BUTTON_B, JOY_BUTTON_LEFT_SHOULDER)
		_axis(JOY_AXIS_TRIGGER_RIGHT, 0.0)
		_let_go()

	## Stands before the nearest foe and lets `n` blows come: "take" them, "dodge" them (B) or "parry" them (LT).
	func do_defend(how: String, n: int, seconds := 30.0) -> void:
		var end := Time.get_ticks_msec() + int(seconds * 1000.0)
		var was := -1
		var tell := 0
		while Time.get_ticks_msec() < end and blows.size() < n:
			await get_tree().process_frame
			var f: SliceFoe = null
			for o: SliceFoe in main.coop.foes.values():
				if is_instance_valid(o) and o.alive() and (f == null or o.global_position.distance_to(main.player.global_position) < f.global_position.distance_to(main.player.global_position)):
					f = o
			if f == null:
				break
			var d := (f.global_position - main.player.global_position) * Vector3(1, 0, 1)
			_steer(d, d.length() > 2.0)
			if f.state == SliceFoe.TELL and was != f.state:
				tell = Time.get_ticks_msec()
				var hp := main.player.hp
				_let_go()
				while Time.get_ticks_msec() - tell < 300:
					await get_tree().process_frame
				if how == "dodge":
					await do_press(JOY_BUTTON_B)
				elif how == "parry":
					await do_pull(JOY_AXIS_TRIGGER_LEFT, 12)
				while Time.get_ticks_msec() - tell < 900:
					await get_tree().process_frame
				blows.append(main.player.hp - hp)
				was = -1
				continue
			was = f.state
		_let_go()

	var blows: Array = []

	func felt() -> Array:
		var out := blows.duplicate()
		blows.clear()
		return out

	var _shots := ""

	## A picture of this television. Without a graphics card only what is kept is drawn.
	func do_shot(name_: String) -> void:
		RenderingServer.render_loop_enabled = true
		await do_frames(5)
		await RenderingServer.frame_post_draw
		get_viewport().get_texture().get_image().save_png(_shots.path_join(name_ + ".png"))
		RenderingServer.render_loop_enabled = false

	func do_pull(a: int, frames: int) -> void:
		await get_tree().process_frame
		_axis(a, 1.0)
		await do_frames(frames)
		_axis(a, 0.0)
		await do_frames(3)

	## The battery is flat, or the controller is back.
	func battery(there: bool) -> void:
		Input.joy_connection_changed.emit(0, there)

	func stick(a: int, v: float) -> void:
		_axis(a, v)

	func set_pace(n: int) -> void:
		pace = n

	func where_is_tanic() -> Vector3:
		return main.world.tanic

	# -------------------------------------------------------------- the television

	## Everything that can be read on it: [words, place, how strong 0..1, lit, cut off, kind].
	func tv() -> Array:
		var out := []
		_read(main.hud.get_child(0), 1.0, get_viewport().get_visible_rect(), out)
		return out

	func _read(n: Node, a: float, clip: Rect2, out: Array) -> void:
		if n is Control:
			if not n.visible:
				return
			a *= n.modulate.a
			if a < 0.05:
				return
			var r: Rect2 = n.get_global_rect()
			var words := ""
			var cut := false
			if n is Label:
				words = n.text
				var wide: float = n.get_theme_font("font").get_multiline_string_size(words, HORIZONTAL_ALIGNMENT_LEFT, -1, n.get_theme_font_size("font_size")).x
				if n.autowrap_mode == TextServer.AUTOWRAP_OFF:
					cut = n.text_overrun_behavior != TextServer.OVERRUN_NO_TRIMMING and wide > r.size.x + 1.0
				else:
					cut = n.get_visible_line_count() < n.get_line_count()
			elif n is RichTextLabel:
				words = n.get_parsed_text()
			elif n is Button:
				words = n.text
				var value := n.get_node_or_null("Value") as Label
				if value:
					words += "  [%s]" % value.text
				cut = n.clip_text and n.get_theme_font("font").get_string_size(n.text, HORIZONTAL_ALIGNMENT_LEFT, -1, n.get_theme_font_size("font_size")).x > r.size.x - 24.0
			if words.strip_edges() and clip.intersects(r) and not n.name == "Value":
				out.append([words, r, a, n is Button and n.has_focus(), cut, n.get_class()])
			if n is ScrollContainer:
				clip = clip.intersection(r)
		for c in n.get_children():
			_read(c, a, clip, out)

	func _watch() -> void:
		var t := Time.get_ticks_msec() - _begun
		var now := {}
		for it: Array in tv():
			now[it[0]] = true
			if not _now.has(it[0]):
				_now[it[0]] = t
		for w: String in _now.keys():
			if not now.has(w):
				_past.append([w, _now[w], t])
				_now.erase(w)

	## What has stood there since it was last asked, and for how long: [words, from, to]; `to` is -1 for what still stands.
	func past(clear := false) -> Array:
		var out := _past.duplicate()
		for w: String in _now:
			out.append([w, _now[w], -1])
		if clear:
			_past.clear()
		return out

	func clock() -> int:
		return Time.get_ticks_msec() - _begun

	func me() -> Dictionary:
		var p := main.player
		return {"pos": p.global_position, "yaw": p.yaw.rotation.y, "hp": p.hp, "controls": p.controls, "screen": main.hud.screen, "view": main.hud.together(), "paused": get_tree().paused,
			"lit": _lit().text if _lit() else "", "lock": p.lock_on != null, "held": p.bag.equipped("main").get("id", ""), "xp": p.progress.xp, "swing": p._swing, "dodge": p._dodge, "blocking": p.blocking,
			"state": Net.state, "code": Net.code, "name": Net.my_name, "menu": Pad.menu, "missing": Pad.missing, "vel": p.velocity, "speaks": main._lines.size(), "text": main.hud._title.text}


# ------------------------------------------------------------------ this side

func _ready() -> void:
	var args := {}
	for a in OS.get_cmdline_user_args():
		args[a.get_slice("=", 0)] = a.get_slice("=", 1)
	if args.has("console"):
		var c := PadConsole.new()
		add_child(c)
		c.begin(args)
		return
	rough_scene = "res://tests/rough/pad_rough.tscn"
	net.at = "0.0.0.0"
	super()


## Whole games as somebody finds them who starts them: nothing done for them but, with "knife", Tanic's first notice.
## `host` has the port the door leads to; the others have ports of their own, as on consoles of their own.
## The first one is drawn, into `shots`, if that is given.
func consoles(names: Array, more: Array = [], fresh := true, host := "", shots := "") -> Array[Console]:
	var out: Array[Console] = []
	for n: String in names:
		var c := Console.new()
		c.name = n
		c.folder = "user://pad_%d_%s" % [OS.get_process_id(), n]
		if fresh:
			_sweep(c.folder)
			DirAccess.remove_absolute(c.folder + ".json")
		var args := ["--headless", "--path", ProjectSettings.globalize_path("res://"), rough_scene, "--",
			"console", "name=" + n, "folder=" + c.folder, "port=%d" % (_port if n == (host if host else names[0]) else _port + 10 * (1 + names.find(n))), "find=%d" % (_port + 1), "line=%d" % _server.get_local_port(), "door=%d" % door] + more
		if shots and n == names[0]:
			args = ["--resolution", "1920x1080"] + args.slice(1) + ["shots=" + shots]
		c.pid = OS.create_process(OS.get_executable_path(), args, false)
		var end := Time.get_ticks_msec() + 60000
		while not _server.is_connection_available() and Time.get_ticks_msec() < end:
			OS.delay_msec(10)
		c.line = PacketPeerStream.new()
		c.line.input_buffer_max_size = 1 << 22
		c.line.output_buffer_max_size = 1 << 22
		c.line.stream_peer = _server.take_connection()
		_all.append(c)
		out.append(c)
	return out


func network(which: String) -> void:
	var n: Array = NETS.get(which, NETS.good)
	net.delay = n[0]
	net.jitter = n[1]
	net.loss = n[2]
	net.hold = n[3]
	net.holds = n[4]


## Buttons on one console, and wait until they have all been pressed.
func play(c: Console, steps: Array, patience := 60.0) -> bool:
	c.ask(["play", steps])
	return finish(c, patience)


func finish(c: Console, patience := 60.0) -> bool:
	var end := Time.get_ticks_msec() + int(patience * 1000.0)
	var d: Array = c.ask(["played"])
	var wrong: Array = d[1]
	while not d[0] and Time.get_ticks_msec() < end:
		OS.delay_msec(15)
		d = c.ask(["played"])
		wrong.append_array(d[1])
	if not d[0]:
		wrong.append("still pressing after %d s" % patience)
	for w: String in wrong:
		ok(false, "%s's controller: %s" % [c.name, w], " | ".join(words(c)).left(200))
	return wrong.is_empty()


## All that stands on a television, a line each.
func words(c: Console) -> Array:
	return (c.ask(["tv"]) as Array).map(func(it: Array) -> String: return ("> " if it[3] else "") + it[0] + (" {cut off}" if it[4] else ""))


## Whether a television says this within so many seconds.
func reads(c: Console, what: String, patience := 10.0) -> bool:
	var t := Time.get_ticks_msec()
	while Time.get_ticks_msec() - t < patience * 1000.0:
		for it: Array in c.ask(["tv"]):
			if (it[0] as String).contains(what):
				_took = (Time.get_ticks_msec() - t) / 1000.0
				return true
		OS.delay_msec(20)
	return false

var _took := 0.0
var _table: Array[String] = []


func expect(c: Console, what: String, patience := 10.0) -> bool:
	var good := reads(c, what, patience)
	ok(good, "%s's television says '%s' within %d s" % [c.name, what, patience], [] if good else words(c))
	if good:
		print("    %s reads '%s' (%.1f s)" % [c.name, what, _took])
	return good


func show_tv(c: Console, when: String) -> void:
	print("  [%s, %s] %s" % [c.name, when, " | ".join(words(c)).replace("\n", " / ")])


## How long each of these stood on a television, from what it remembers.
func stood(c: Console, what: String) -> Array:
	var out := []
	var now: int = c.ask(["clock"])
	for it: Array in c.ask(["past"]):
		if (it[0] as String).contains(what):
			out.append([it[0], ((now if it[2] < 0 else it[2]) - it[1]) / 1000.0])
	return out


func _rough(args: Dictionary) -> void:
	network(args.get("net", "good"))
	if args.has("evening"):
		_evening(args)
	if args.has("shoot"):
		_shoot(args)
	if args.is_empty():
		_check()
	for w: String in str(args.get("probe", "")).split(",", false):
		print("--- ", w, "   (", Time.get_time_string_from_system(), ")")
		call("_probe_" + w, args)
		for c in _all:
			c.line.stream_peer.disconnect_from_host()
			var end := Time.get_ticks_msec() + 3000
			while OS.is_process_running(c.pid) and Time.get_ticks_msec() < end:
				OS.delay_msec(20)
			if OS.is_process_running(c.pid):
				OS.kill(c.pid)
			_sweep(c.folder)
			DirAccess.remove_absolute(c.folder + ".json")
		_all.clear()


# ------------------------------------------------------------------ what was found here and cured

## About 25 seconds. Three games, by controller, over a door that loses nothing.
func _check() -> void:
	var c := consoles(["Ash", "Bea", "Cole"], ["named"])
	var a := c[0]
	var b := c[1]
	var d := c[2]
	open_world(a)
	play(a, [["press", MENU], ["choose", "Play together"], ["choose", "Advanced"]]) # to read the address out
	for x: Console in [b, d]:
		play(x, [["press", MENU], ["choose", "Play together"]])
		expect(x, "Ash's Realm", 15.0)
	_twice(b, func() -> void: play(b, [["reach", "Ash's Realm"], ["twice", A]]),
		func() -> void:
			b.ask(["leave"])
			reads(b, "Ash's Realm", 15.0))
	ok(me(b).state == Net.JOINING, "A pressed twice on a world knocks there, and does not give up at once", words(b))
	expect(a, "Bea wants to join", 10.0) # beside the title "Advanced"
	play(a, [["choose", "Connection details"]])
	ok(reads(a, "Bea wants to join", 2.0), "a knock is to be read at Connection details too", words(a))
	play(a, [["press", B], ["press", B], ["press", B], ["press", B]])
	play(d, [["choose", "Ash's Realm"]])
	until(a, "two are at the door", func(s: Dictionary) -> bool: return s.asking.size() == 2, 10.0)
	play(a, [["press", MENU], ["frames", 30], ["twice", A]])
	expect(b, "Bea joined the world.", 15.0)
	if a.ask(["took"]) < 300: # else this machine was too slow to press twice in one go
		same(a.see().asking, ["Cole"], "A pressed twice at the door lets Bea in and does not send Cole away")
	play(a, [["press", B]])
	a.ask(["aside", true])
	expect(b, "The connection was lost. Trying again.", 10.0)
	a.ask(["aside", false])
	until(a, "Bea is back in", func(s: Dictionary) -> bool: return s.roster.size() == 2, 30.0)
	OS.delay_msec(300)
	b.ask(["battery", false])
	expect(b, "The world goes on", 5.0)
	OS.delay_msec(300)
	ok(not (b.ask(["tv"]) as Array).any(func(it: Array) -> bool: return (it[0] as String).contains("controller was lost") and it[4]), "\"The controller was lost\" is there to its last word", words(b))
	b.ask(["battery", true])


## Presses twice; again, after `undo`, if this machine was so slow that it was not twice in one go.
func _twice(c: Console, press: Callable, undo: Callable) -> void:
	for i in 5:
		press.call()
		OS.delay_msec(300)
		if c.ask(["took"]) < 300:
			return
		undo.call()


# ------------------------------------------------------------------ single questions

const MENU := JOY_BUTTON_START
const A := JOY_BUTTON_A
const B := JOY_BUTTON_B


func open_world(a: Console) -> String:
	play(a, [["press", MENU], ["choose", "Play together"], ["choose", "Open my world"], ["press", B], ["press", B]])
	return a.ask(["me"]).code


## B's side up to the moment somebody has to answer.
func knock(b: Console, host := "Ash") -> void:
	play(b, [["press", MENU], ["choose", "Play together"]])
	expect(b, host + "'s Realm", 10.0)
	play(b, [["choose", host + "'s Realm"]])


func in_together(a: Console, b: Console) -> void:
	open_world(a)
	knock(b)
	expect(a, "Bea wants to join", 5.0)
	play(a, [["press", MENU], ["press", A]])
	expect(b, "Bea joined the world.", 8.0)
	OS.delay_msec(300)


func me(c: Console) -> Dictionary:
	return c.ask(["me"])


## Somebody knocks while the host has a part of Play together open: the address they are reading out, the details, a letter.
func _probe_unseen(_args: Dictionary) -> void:
	var c := consoles(["Ash", "Bea"], ["named"])
	var a := c[0]
	var b := c[1]
	open_world(a)
	for where: Array in [[], ["Play together"], ["Play together", "Advanced"], ["Play together", "Advanced", "Connection details"], ["Settings"]]:
		var steps := [] if where.is_empty() else [["press", MENU]]
		for w: String in where:
			steps.append(["choose", w])
		play(a, steps)
		knock(b)
		OS.delay_msec(300)
		var seen := reads(a, "Bea wants to join", 5.0)
		print("  host at %s: '%s' %s" % [where, "Bea wants to join", "stands there after %.1f s" % _took if seen else "IS NOWHERE in 5 s"])
		if not seen:
			show_tv(a, "somebody knocks")
		ok(seen, "a knock is to be seen at %s" % [where])
		play(b, [["press", B], ["press", B], ["press", B]])
		b.ask(["leave"])
		play(a, [["press", B], ["press", B], ["press", B], ["press", B]])
		if me(a).screen != "":
			play(a, [["press", B]])
		OS.delay_msec(300)


## A thumb that presses twice, or three times, on "Ash's Realm".
func _probe_twice(_args: Dictionary) -> void:
	var c := consoles(["Ash", "Bea"], ["named"])
	var a := c[0]
	var b := c[1]
	open_world(a)
	for gap: int in [6, 12, 18]: # frames down and frames up: 100, 200, 300 ms
		b.ask(["set_pace", 3])
		if me(b).screen == "":
			play(b, [["press", MENU], ["choose", "Play together"]])
		reads(b, "Ash's Realm", 10.0)
		play(b, [["reach", "Ash's Realm"]])
		b.ask(["set_pace", gap / 2])
		play(b, [["press", A], ["press", A]])
		OS.delay_msec(600)
		var still: bool = me(b).state == Net.JOINING
		print("  A twice, %d ms apart: %s, lit '%s'" % [gap * 1000 / 60, "still knocking" if still else "NO LONGER KNOCKING", me(b).lit])
		ok(still, "pressing A twice still knocks")
		play(b, [["press", A]])
		OS.delay_msec(300)
		print("  and a third: state %s, lit '%s', '%s'" % [["alone", "joining", "host", "guest"][me(b).state], me(b).lit, me(b).name])
		ok(me(b).state != Net.HOST, "and three times does not open one's own world")
		b.ask(["set_pace", 3])
		b.ask(["leave"])
		OS.delay_msec(300)




func _evening(args: Dictionary) -> void:
	var c := consoles(["Ash", "Bea"], [] if args.has("new") else ["knife"])
	var a := c[0]
	var b := c[1]
	show_tv(a, "at the start")
	print("step 3")
	for x: Console in c:
		play(x, [["press", JOY_BUTTON_START], ["choose", "Play together"]])
		show_tv(x, "Play together")
		play(x, [["choose", "Your name"]])
		show_tv(x, "Your name")
		for i in 8:
			play(x, [["press", JOY_BUTTON_X]])
		play(x, [["spell", x.name.left(1)], ["spell", x.name.substr(1)]])
		show_tv(x, "typed")
		play(x, [["choose", "Keep"]])
		expect(x, "Your name:  " + x.name, 2.0)
	print("step 4")
	play(a, [["choose", "Open my world"]])
	show_tv(a, "open")
	expect(a, "Here: Ash", 2.0)
	var code: String = a.ask(["me"]).code
	expect(a, code, 1.0)
	play(a, [["press", JOY_BUTTON_B], ["press", JOY_BUTTON_B]])
	same(a.ask(["me"]).screen, "", "B, twice, is back in the game")
	show_tv(a, "back in the game")
	print("step 5")
	show_tv(b, "looking")
	expect(b, "Ash's Realm", 10.0)
	show_tv(b, "found")
	play(b, [["choose", "Enter world code"]])
	show_tv(b, "code board")
	play(b, [["spell", code], ["choose", "Join"]])
	expect(b, "Waiting for the host to let you in...", 5.0)
	expect(a, "Bea wants to join", 5.0)
	show_tv(a, "somebody knocks")
	show_tv(b, "waits")
	play(a, [["press", JOY_BUTTON_START]])
	show_tv(a, "Menu at the door")
	play(a, [["choose", "Not now"]])
	same(a.ask(["me"]).screen, "", "and back in the game")
	expect(b, "Ash did not let you in.", 5.0)
	show_tv(b, "refused")
	expect(b, "Ash's Realm", 10.0)
	play(b, [["choose", "Ash's Realm"]])
	expect(a, "Bea wants to join", 5.0)
	play(a, [["press", JOY_BUTTON_START], ["choose", "Let Bea in"]])
	expect(a, "Bea joined the world.", 5.0)
	expect(b, "Bea joined the world.", 5.0)
	OS.delay_msec(500)
	show_tv(a, "together")
	show_tv(b, "together")
	print("  where: ", a.ask(["me"]).pos, " ", b.ask(["me"]).pos)
	_evening_2(a, b, code, args)


func step(n: int) -> void:
	print("step %d   (%s)" % [n, Time.get_time_string_from_system()])


func _evening_2(a: Console, b: Console, code: String, args: Dictionary) -> void:
	step(6)
	a.ask(["play", [["walk", Vector3(-1.0, 0, 8), 1.0, 15.0, true]]])
	play(b, [["walk", Vector3(-0.5, 0, 16), 1.0, 15.0]])
	finish(a)
	OS.delay_msec(400)
	var sa := a.see()
	var sb := b.see()
	ok(who(sb, "Ash").pos.distance_to(sa.pos) < 0.5 and who(sa, "Bea").pos.distance_to(sb.pos) < 0.5, "each stands where they stand on the other's television", [sa.pos, who(sb, "Ash").pos, sb.pos, who(sa, "Bea").pos])
	show_tv(a, "after a walk")
	show_tv(b, "after a walk")
	step(7)
	for i in 3:
		play(b, [["press", JOY_BUTTON_Y], ["frames", 30]])
		OS.delay_msec(200)
		print("  Y: Bea holds '%s', Ash sees '%s'" % [b.ask(["me"]).held, who(a.see(), "Bea").held])
	play(b, [["press", JOY_BUTTON_DPAD_UP], ["frames", 10]])
	show_tv(b, "bag")
	play(b, [["choose", "Stump Shield"], ["frames", 10]])
	show_tv(b, "after A on the shield")
	play(b, [["press", JOY_BUTTON_B]])
	if b.ask(["me"]).held != "wpn_stone_knife":
		play(b, [["press", JOY_BUTTON_Y], ["frames", 5]])
	if a.ask(["me"]).held != "wpn_stone_knife":
		play(a, [["press", JOY_BUTTON_Y], ["frames", 5]])
	step(8)
	# out by the north road
	a.ask(["play", [["walk", Vector3(-1.0, 0, -28), 1.5, 30.0, true]]])
	play(b, [["walk", Vector3(-1.0, 0, -28), 1.5, 30.0, true]])
	finish(a)
	var h := a.see()
	var g := 0
	for n: int in h.foes:
		if h.foes[n].kind == "goblin" and (g == 0 or h.foes[n].pos.distance_to(h.pos) < h.foes[g].pos.distance_to(h.pos)):
			g = n
	var xp := [a.ask(["me"]).xp, b.ask(["me"]).xp]
	a.ask(["play", [["fight", 40.0, g]]])
	b.ask(["play", [["fight", 40.0, g]]])
	finish(a, 60.0)
	finish(b, 60.0)
	OS.delay_msec(500)
	print("  xp before %s, after %s; health %.0f %.0f" % [xp, [a.ask(["me"]).xp, b.ask(["me"]).xp], a.ask(["me"]).hp, b.ask(["me"]).hp])
	ok(a.ask(["me"]).xp >= xp[0] + 14 and b.ask(["me"]).xp >= xp[1] + 14, "both get the experience")
	show_tv(a, "after the goblin")
	show_tv(b, "after the goblin")
	step(10)
	for i in 6:
		for x: Console in [a, b]: # until they have rested enough
			if x.ask(["me"]).hp <= 0.0:
				OS.delay_msec(3000)
		a.ask(["play", [["walk", Vector3(-1.0, 0, -40), 2.0, 30.0, true], ["walk", Vector3(-4.0, 0, -52), 2.0, 20.0]]])
		play(b, [["walk", Vector3(-1.0, 0, -40), 2.0, 30.0, true], ["walk", Vector3(-6.0, 0, -52), 2.0, 20.0]])
		finish(a)
		var boss := 0
		h = a.see()
		for n: int in h.foes:
			if h.foes[n].kind == "cookie":
				boss = n
		if boss == 0:
			break
		a.ask(["play", [["fight", 45.0, boss]]])
		b.ask(["play", [["fight", 45.0, boss]]])
		if i == 0:
			reads(a, "Cookie", 10.0)
			OS.delay_msec(1500)
			show_tv(a, "the boss")
			show_tv(b, "the boss")
			print("  boss health ", h.foes[boss].max)
		finish(a, 60.0)
		finish(b, 60.0)
		h = a.see()
		print("  after a bout: boss %s, health %.0f %.0f" % [h.foes[boss].hp if h.foes.has(boss) else "down", a.ask(["me"]).hp, b.ask(["me"]).hp])
		if not h.foes.has(boss):
			break
	for x: Console in [a, b]:
		reads(x, "has fallen", 3.0)
		show_tv(x, "the boss is down")
	step(11)
	for x: Console in [a, b]:
		for w: Vector3 in [Vector3(-1, 0, -28), Vector3(-1, 0, 0), Vector3(-20, 0, -0.5), Vector3(-32.0, 0, -0.5)]:
			x.ask(["play", [["walk", w, 1.5, 40.0, true]]])
	for x: Console in [a, b]:
		finish(x, 120.0)
	if a.ask(["me"]).held != "wpn_stone_pick":
		play(a, [["press", JOY_BUTTON_Y]])
	if b.ask(["me"]).held != "wpn_stone_pick":
		play(b, [["press", JOY_BUTTON_Y]])
	var rock: int = a.see().rock
	for x: Array in [[a, -1.5], [b, 1.5]]:
		var to := Vector3(-46.0, 0, x[1])
		x[0].ask(["play", [["walk", Vector3(-33.0, 0, x[1]), 0.5, 10.0], ["face", to], ["pull", JOY_AXIS_TRIGGER_RIGHT, 480]]])
	finish(a)
	finish(b)
	print("  dug: ", a.see().rock != rock, " the same on both: ", a.see().rock == b.see().rock)
	for x: Array in [[a, 1.5], [b, -1.5]]:
		x[0].ask(["play", [["walk", Vector3(-31.0, 0, x[1]), 0.7, 8.0], ["walk", Vector3(-34.5, 0, x[1]), 0.7, 5.0]]])
	for x: Console in [a, b]:
		var d: Array = x.ask(["played"])
		while not d[0]:
			d = x.ask(["played"])
	OS.delay_msec(10000)
	same(a.see().rock, b.see().rock, "the same hole on both after ten seconds")
	play(b, [["press", JOY_BUTTON_START], ["choose", "Play together"], ["choose", "Advanced"], ["choose", "Connection details"]])
	show_tv(b, "Connection details")
	ok(not reads(b, "our rock is not", 0.2), "no line about the rock")
	play(b, [["press", JOY_BUTTON_B], ["press", JOY_BUTTON_B], ["press", JOY_BUTTON_B], ["press", JOY_BUTTON_B]])
	same(b.ask(["me"]).screen, "", "B four times leads out")
	step(12)
	play(a, [["press", JOY_BUTTON_DPAD_UP, JOY_BUTTON_LEFT_SHOULDER], ["frames", 5]])
	show_tv(a, "LB + D-pad up")
	play(a, [["choose", "Hello!"]])
	expect(a, "Ash: Hello!", 2.0)
	expect(b, "Ash: Hello!", 2.0)
	var was: Dictionary = b.ask(["me"])
	play(b, [["press", JOY_BUTTON_DPAD_UP, JOY_BUTTON_LEFT_SHOULDER], ["choose", "Write a message"], ["spell", "G"], ["spell", "o left"], ["press", JOY_BUTTON_LEFT_SHOULDER], ["spell", "!"]])
	show_tv(b, "written")
	var now: Dictionary = b.ask(["me"])
	ok(now.pos.distance_to(was.pos) < 0.05 and now.swing <= 0.0 and now.dodge <= 0.0 and now.held == was.held, "the hero neither moved nor swung", [was, now])
	play(b, [["press", JOY_BUTTON_START]])
	expect(a, "Bea: Go left!", 2.0)
	expect(b, "Bea: Go left!", 2.0)
	same(b.ask(["me"]).screen, "", "and is back in the game")
	step(13)
	play(b, [["press", JOY_BUTTON_START], ["choose", "Settings"], ["frames", 5]])
	show_tv(b, "Settings")
	play(b, [["press", JOY_BUTTON_LEFT_SHOULDER], ["frames", 5]])
	show_tv(b, "Settings, Play together")
	play(b, [["choose", "Text chat"], ["frames", 5]])
	expect(b, "Text chat  [Off]", 1.0)
	play(b, [["press", JOY_BUTTON_B], ["press", JOY_BUTTON_B]])
	same(b.ask(["me"]).screen, "", "out again")
	play(a, [["press", JOY_BUTTON_DPAD_UP, JOY_BUTTON_LEFT_SHOULDER], ["choose", "Come to me."]])
	expect(a, "Ash: Come to me.", 2.0)
	ok(not reads(b, "Come to me.", 2.0), "B sees nothing")
	play(b, [["press", JOY_BUTTON_START], ["choose", "Settings"], ["press", JOY_BUTTON_LEFT_SHOULDER], ["choose", "Text chat"], ["frames", 5]])
	expect(b, "Text chat  [On]", 1.0)
	play(b, [["press", JOY_BUTTON_B], ["press", JOY_BUTTON_B]])
	step(14)
	play(a, [["press", JOY_BUTTON_START], ["frames", 5]])
	show_tv(a, "the menu, left open")
	was = b.ask(["me"])
	play(b, [["walk", Vector3(-20, 0, -0.5), 1.5, 15.0]])
	ok(b.ask(["me"]).pos.distance_to(was.pos) > 3.0 and not b.see().paused, "B plays on")
	play(a, [["press", JOY_BUTTON_B]])
	step(15)
	b.ask(["aside", true])
	expect(a, "Bea left the world.", 10.0)
	OS.delay_msec(int(float(args.get("aside", "20")) * 1000.0))
	b.ask(["aside", false])
	expect(a, "Bea joined the world.", 20.0)
	ok(a.see().asking == [], "A is not asked")
	expect(b, "Bea joined the world.", 10.0)
	show_tv(a, "B is back")
	show_tv(b, "B is back")
	step(16)
	a.ask(["aside", true])
	expect(b, "The connection was lost. Trying again.", 10.0)
	show_tv(b, "the host is aside")
	OS.delay_msec(int(float(args.get("aside", "20")) * 1000.0))
	show_tv(b, "the host is still aside")
	a.ask(["aside", false])
	expect(b, "Bea joined the world.", 20.0)
	show_tv(a, "A is back")
	show_tv(b, "A is back")
	step(17)
	a.ask(["cut"])
	expect(a, "Your world opens again when it is back", 10.0)
	show_tv(a, "the network is gone")
	expect(a, "Your world is open again.", 20.0)
	expect(b, "Bea joined the world.", 30.0)
	show_tv(a, "the network is back")
	show_tv(b, "the network is back")
	until(a, "Bea is in the world again", func(x: Dictionary) -> bool: return x.roster.size() == 2, 15.0)
	same(a.see().roster, ["Ash", "Bea"], "once, under the same name")
	step(18)
	xp[1] = b.ask(["me"]).xp
	play(b, [["press", JOY_BUTTON_START], ["choose", "Play together"], ["frames", 3]])
	show_tv(b, "Play together, as a guest")
	play(b, [["choose", "Go back to my own world"], ["frames", 30]])
	show_tv(b, "at home, the page still open")
	ok(not b.see().visiting and b.ask(["me"]).xp == xp[1], "home with what B earned", b.ask(["me"]))
	print("  B stands at %s" % b.ask(["me"]).pos)
	expect(a, "Bea left the world.", 5.0)
	step(19)
	expect(b, "Ash's Realm", 10.0)
	play(b, [["choose", "Ash's Realm"]])
	expect(a, "Bea wants to join", 5.0)
	play(a, [["press", JOY_BUTTON_START], ["choose", "Let Bea in"]])
	expect(b, "Bea joined the world.", 5.0)
	OS.delay_msec(500)
	play(a, [["press", JOY_BUTTON_START], ["choose", "Play together"], ["choose", "Close my world"], ["frames", 3]])
	show_tv(a, "Close my world, once")
	ok(b.see().state == Net.GUEST, "one press closes nothing")
	play(a, [["press", JOY_BUTTON_A]])
	expect(b, "The host has gone. Your character is safe.", 5.0)
	OS.delay_msec(300)
	show_tv(b, "the host has gone")
	show_tv(a, "closed")
	step(20)
	play(a, [["choose", "Open my world"]])
	expect(a, code, 2.0)
	play(a, [["press", JOY_BUTTON_B], ["press", JOY_BUTTON_B]])
	var before := [a.ask(["saved"]), b.ask(["saved"])]
	before[0].xp = a.ask(["me"]).xp
	before[1].xp = b.ask(["me"]).xp
	for x: Console in [a, b]:
		x.line.stream_peer.disconnect_from_host()
		OS.delay_msec(300)
		if OS.is_process_running(x.pid):
			OS.kill(x.pid)
		_all.erase(x)
	var again := consoles(["Ash", "Bea"], [], false, "Bea")
	for i in 2:
		var s: Dictionary = again[i].see()
		ok(s.rock == before[i].rock and s.xp == before[i].xp and s.pos.distance_to(before[i].pos) < 1.0, again[i].name + "'s journey is loaded", [s.pos, before[i]])
		show_tv(again[i], "started again")
	step(21)
	a = again[0]
	b = again[1]
	play(b, [["press", JOY_BUTTON_START], ["choose", "Play together"], ["frames", 3], ["choose", "Open my world"], ["frames", 3]])
	show_tv(b, "B opens")
	var code2: String = b.ask(["me"]).code
	play(b, [["press", JOY_BUTTON_B], ["press", JOY_BUTTON_B]])
	play(a, [["press", JOY_BUTTON_START], ["choose", "Play together"]])
	expect(a, "Bea's Realm", 10.0)
	show_tv(a, "A looks")
	play(a, [["choose", "Enter world code"], ["spell", code2], ["press", JOY_BUTTON_START]])
	expect(b, "Ash wants to join", 5.0)
	play(b, [["press", JOY_BUTTON_START], ["choose", "Let Ash in"]])
	expect(a, "Ash joined the world.", 5.0)
	expect(b, "Ash joined the world.", 5.0)
	OS.delay_msec(300)
	show_tv(a, "the other way round")
	show_tv(b, "the other way round")


## A knock while the host is in a fight, alone in their world; and once more with a friend in it.
func _probe_fight(_args: Dictionary) -> void:
	var c := consoles(["Ash", "Bea"], ["named", "knife"])
	var a := c[0]
	var b := c[1]
	open_world(a)
	play(a, [["walk", Vector3(-1.0, 0, -28), 1.5, 30.0, true]])
	play(b, [["press", MENU], ["choose", "Play together"]])
	expect(b, "Ash's Realm", 10.0)
	a.ask(["play", [["fight", 12.0]]])
	OS.delay_msec(2500)
	var was := me(a)
	play(b, [["choose", "Ash's Realm"]])
	expect(a, "Bea wants to join", 3.0)
	show_tv(a, "in the fight")
	OS.delay_msec(1500)
	var now := me(a)
	print("  Ash in the fight: controls %s, hp %.0f -> %.0f, moved %.1f m" % [now.controls, was.hp, now.hp, now.pos.distance_to(was.pos)])
	ok(now.controls and now.screen == "", "the fight goes on under Ash's hands")
	finish(a)
	a.ask(["play", [["walk", Vector3(-24.0, 0, -44.0), 4.0, 10.0]]])
	OS.delay_msec(1500)
	# the stick is still held when Menu is pressed, and for a moment longer
	for way: Array in [["down", 1.0], ["up", -1.0]]:
		finish(a)
		play(a, [["axis", JOY_AXIS_LEFT_Y, way[1]], ["frames", 20], ["press", MENU], ["frames", 25], ["axis", JOY_AXIS_LEFT_Y, 0.0], ["frames", 5]])
		print("  Menu with the stick held %s: lit '%s', paused %s" % [way[0], me(a).lit, me(a).paused])
		show_tv(a, "the door, stick held " + way[0])
		play(a, [["press", B]])
	play(a, [["press", MENU], ["press", A]])
	expect(b, "Bea joined the world.", 8.0)
	print("  after letting in: ", me(a))


## The controller's battery is flat in a fight, with the stick pushed; and in the middle of a letter board.
func _probe_battery(_args: Dictionary) -> void:
	var c := consoles(["Ash", "Bea"], ["named", "knife"])
	var a := c[0]
	var b := c[1]
	in_together(a, b)
	b.ask(["play", [["axis", JOY_AXIS_LEFT_Y, -1.0], ["axis", JOY_AXIS_TRIGGER_LEFT, 1.0]]])
	OS.delay_msec(1000)
	print("  before: ", me(b))
	b.ask(["battery", false])
	OS.delay_msec(700)
	show_tv(b, "the battery is flat")
	print("  after: ", me(b))
	show_tv(a, "meanwhile")
	b.ask(["battery", true])
	OS.delay_msec(300)
	show_tv(b, "it is back")
	play(b, [["axis", JOY_AXIS_LEFT_Y, 0.0], ["axis", JOY_AXIS_TRIGGER_LEFT, 0.0], ["press", A], ["frames", 10]])
	print("  after A: ", me(b))
	ok(me(b).screen == "" and me(b).controls, "one press is back in the game")
	play(b, [["press", JOY_BUTTON_DPAD_UP, JOY_BUTTON_LEFT_SHOULDER], ["choose", "Write a message"], ["spell", "W"], ["spell", "ait"]])
	b.ask(["battery", false])
	OS.delay_msec(500)
	show_tv(b, "the battery is flat on the letter board")
	b.ask(["battery", true])
	# by design (scripts/input/pad_hold.gd): what comes down in the first 0.25 s was held before, and the first press only answers
	OS.delay_msec(500)
	play(b, [["press", A], ["spell", "s"], ["press", MENU]])
	expect(a, "Bea: Waits", 2.0)
	# alone: the world stands still
	play(b, [["press", MENU], ["choose", "Play together"], ["choose", "Go back to my own world"], ["press", B], ["press", B], ["press", B]])
	print("  home: ", me(b).screen, " ", me(b).view)
	if me(b).screen:
		play(b, [["press", B]])
	b.ask(["battery", false])
	OS.delay_msec(400)
	show_tv(b, "flat, alone")
	print("  paused: ", me(b).paused)


## Both in menus and on letter boards at once, while news arrives.
func _probe_boards(_args: Dictionary) -> void:
	var c := consoles(["Ash", "Bea", "Cole"], ["named", "knife"])
	var a := c[0]
	var b := c[1]
	var d := c[2]
	in_together(a, b)
	for x: Console in [a, b]:
		play(x, [["press", JOY_BUTTON_DPAD_UP, JOY_BUTTON_LEFT_SHOULDER], ["choose", "Write a message"]])
	a.ask(["play", [["spell", "W"], ["spell", "here"]]])
	b.ask(["play", [["spell", "H"], ["spell", "ere"]]])
	finish(a)
	finish(b)
	show_tv(a, "writing")
	show_tv(b, "writing")
	play(a, [["press", MENU]])
	OS.delay_msec(300)
	show_tv(b, "Ash has written, Bea still writes")
	knock(d)
	OS.delay_msec(300)
	show_tv(b, "Cole knocks, Bea writes")
	play(a, [["press", JOY_BUTTON_DPAD_UP, JOY_BUTTON_LEFT_SHOULDER], ["frames", 10]])
	show_tv(a, "Cole knocks, Ash looks at what was written")
	play(a, [["press", B], ["press", MENU], ["frames", 5]])
	show_tv(a, "Menu")
	play(a, [["press", A]])
	expect(d, "Cole joined the world.", 8.0)
	show_tv(b, "Cole is in, Bea still writes")
	play(b, [["spell", "now"], ["press", MENU]])
	for x: Console in [a, b, d]:
		expect(x, "Bea: Herenow", 2.0)
	print("  ", [me(a).screen, me(b).screen, me(d).screen])


## Two at the door at once, and a host whose thumb presses twice.
func _probe_three(_args: Dictionary) -> void:
	var c := consoles(["Ash", "Bea", "Cole"], ["named"])
	var a := c[0]
	var b := c[1]
	var d := c[2]
	open_world(a)
	knock(b)
	expect(a, "Bea wants to join", 5.0)
	knock(d)
	OS.delay_msec(500)
	show_tv(a, "two knock")
	play(a, [["press", MENU], ["frames", 5]])
	show_tv(a, "Menu")
	play(a, [["press", A], ["press", A]])
	OS.delay_msec(1000)
	show_tv(a, "after A twice")
	show_tv(b, "Bea")
	show_tv(d, "Cole")
	ok(me(d).state != Net.ALONE, "Cole is not sent away by a second press meant for Bea")


## Every place B leads from, and what the same press does in the game.
func _probe_back(_args: Dictionary) -> void:
	var c := consoles(["Ash", "Bea"], ["named", "knife"])
	var a := c[0]
	var b := c[1]
	var paths := [["Settings"], ["Controls"], ["Credits"], ["Start again"], ["Play together"], ["Play together", "Your name"], ["Play together", "Enter world code"], ["Play together", "Advanced"], ["Play together", "Advanced", "Join by address"], ["Play together", "Advanced", "Connection details"]]
	for p: Array in paths:
		var steps := [["press", MENU]]
		for w: String in p:
			steps.append(["choose", w])
		play(b, steps)
		var line := "  %s" % " > ".join(p)
		for i in 6:
			play(b, [["press", B], ["frames", 2]])
			var m := me(b)
			line += "  -B-> " + (m.text + (" (" + m.lit + ")" if m.lit else "") if m.screen else "game")
			if m.screen == "":
				ok(m.dodge <= 0.0 and m.controls, "and B does not dodge")
				break
		print(line)
		ok(me(b).screen == "", "B leads out of %s" % [p])
	in_together(a, b)
	for p: Array in [["Play together"], ["Play together", "Write to friends"], ["Play together", "Write to friends", "Write a message"], ["Play together", "Advanced"], ["Play together", "Advanced", "Connection details"]]:
		var steps := [["press", MENU]]
		for w: String in p:
			steps.append(["choose", w])
		play(b, steps)
		var line := "  together: %s" % " > ".join(p)
		for i in 6:
			play(b, [["press", B], ["frames", 2]])
			var m := me(b)
			line += "  -B-> " + (m.text + (" (" + m.lit + ")" if m.lit else "") if m.screen else "game")
			if m.screen == "":
				break
		print(line)
		ok(me(b).screen == "", "B leads out of %s" % [p])
	play(b, [["press", JOY_BUTTON_DPAD_UP, JOY_BUTTON_LEFT_SHOULDER], ["choose", "Write a message"], ["press", B], ["frames", 2]])
	print("  LB+up > Write a message -B-> ", me(b).text, " (", me(b).lit, ")")
	play(b, [["press", B], ["frames", 2]])
	print("     -B-> ", me(b).screen)
	# presses that close a screen are not presses in play
	for how: Array in [[["press", MENU], ["press", A]], [["press", MENU], ["press", MENU]], [["press", MENU], ["press", B]], [["press", JOY_BUTTON_DPAD_UP], ["press", JOY_BUTTON_DPAD_UP]], [["press", JOY_BUTTON_DPAD_UP, JOY_BUTTON_LEFT_SHOULDER], ["choose", "Hello!"]]]:
		play(b, how + [["frames", 1]])
		var m := me(b)
		ok(m.screen == "" and m.dodge <= 0.0 and m.swing <= 0.0 and not m.lock, "%s leaves nothing behind in the game" % [how], m)


## Wrong codes and wrong addresses.
func _probe_mistakes(_args: Dictionary) -> void:
	var c := consoles(["Ash", "Bea"], ["named"])
	var a := c[0]
	var b := c[1]
	var code := open_world(a)
	var wrong := code.left(5) + ("A" if code[5] != "A" else "B")
	play(b, [["press", MENU], ["choose", "Play together"], ["choose", "Enter world code"], ["spell", wrong], ["press", MENU], ["frames", 5]])
	show_tv(b, "a wrong code")
	expect(b, "No world has that code.", 12.0)
	show_tv(b, "a wrong code, answered")
	play(b, [["choose", "Enter world code"], ["frames", 3]])
	show_tv(b, "the board again")
	play(b, [["spell", code.left(4)], ["press", MENU], ["frames", 5]])
	show_tv(b, "a code too short")
	play(b, [["choose", "Enter world code"], ["press", MENU], ["frames", 5]])
	show_tv(b, "no code at all")
	play(b, [["choose", "Enter world code"], ["spell", code + "ABC"], ["frames", 5]])
	show_tv(b, "a code too long")
	play(b, [["press", B], ["choose", "Advanced"], ["choose", "Join by address"], ["frames", 3]])
	show_tv(b, "the address board")
	var mine := str((b.ask(["tv"]) as Array)[1][0]).trim_suffix("_")
	print("  begins with ", mine)
	play(b, [["spell", "99"], ["press", MENU], ["frames", 5]])
	show_tv(b, "a wrong address")
	expect(b, "No world answered at", 12.0)
	show_tv(b, "a wrong address, answered")
	play(b, [["choose", "Advanced"], ["choose", "Join by address"], ["frames", 3]])
	show_tv(b, "the address board again")
	play(b, [["press", JOY_BUTTON_X], ["press", JOY_BUTTON_X], ["spell", "."], ["press", MENU], ["frames", 5]])
	show_tv(b, "half an address")


## The host is away for a while; the friend opens the page to see what is going on, and presses A.
func _probe_waiting(_args: Dictionary) -> void:
	var c := consoles(["Ash", "Bea"], ["named", "knife"])
	var a := c[0]
	var b := c[1]
	in_together(a, b)
	b.ask(["past", true])
	a.ask(["aside", true])
	OS.delay_msec(1500)
	show_tv(b, "the host is aside")
	ok(reads(b, "The connection was lost. Trying again.", 0.5), "B is told that the connection was lost")
	play(b, [["press", JOY_BUTTON_DPAD_UP, JOY_BUTTON_LEFT_SHOULDER], ["frames", 5]])
	show_tv(b, "LB + D-pad up meanwhile")
	play(b, [["press", B], ["press", MENU], ["frames", 5]])
	show_tv(b, "Menu meanwhile")
	play(b, [["choose", "Play together"], ["frames", 5]])
	show_tv(b, "Play together meanwhile")
	OS.delay_msec(3000)
	a.ask(["aside", false])
	until(a, "Bea is back", func(x: Dictionary) -> bool: return x.roster.size() == 2, 15.0)
	OS.delay_msec(500)
	show_tv(b, "back in, the page was open")
	print("  ", me(b))


## Let in while another view of the page is open, or while the page is closed.
func _probe_letin(_args: Dictionary) -> void:
	var c := consoles(["Ash", "Bea"], ["named", "knife"])
	var a := c[0]
	var b := c[1]
	open_world(a)
	knock(b)
	play(b, [["choose", "Advanced"], ["choose", "Connection details"]])
	expect(a, "Bea wants to join", 5.0)
	play(a, [["press", MENU], ["press", A]])
	OS.delay_msec(1500)
	show_tv(b, "let in with the details open")
	print("  ", me(b))
	play(b, [["press", B], ["press", B], ["press", B], ["press", B]])
	print("  B four times: ", me(b).screen)
	if me(b).screen:
		play(b, [["press", B]])
	play(b, [["press", MENU], ["choose", "Play together"], ["choose", "Go back to my own world"], ["frames", 30]])
	expect(b, "Ash's Realm", 10.0)
	play(b, [["choose", "Ash's Realm"], ["press", MENU], ["frames", 5]])
	show_tv(b, "the page closed while waiting")
	play(b, [["axis", JOY_AXIS_LEFT_Y, -1.0]])
	play(a, [["press", MENU], ["press", A]])
	OS.delay_msec(1500)
	show_tv(b, "let in while walking")
	print("  ", me(b))
	play(b, [["axis", JOY_AXIS_LEFT_Y, 0.0]])


## Tanic is speaking to the host when somebody knocks.
func _probe_speech(_args: Dictionary) -> void:
	var c := consoles(["Ash", "Bea"], ["named"])
	var a := c[0]
	var b := c[1]
	open_world(a)
	play(b, [["press", MENU], ["choose", "Play together"]])
	expect(b, "Ash's Realm", 10.0)
	play(a, [["walk", Vector3(1.6, 0, 16.6), 0.6, 10.0], ["press", JOY_BUTTON_X], ["frames", 5]])
	show_tv(a, "the noticeboard")
	play(a, [["press", B]])
	var tanic: Vector3 = a.ask(["where_is_tanic"])
	play(a, [["walk", tanic, 1.8, 20.0], ["press", JOY_BUTTON_X], ["frames", 5]])
	show_tv(a, "Tanic speaks")
	play(b, [["choose", "Ash's Realm"]])
	expect(a, "Bea wants to join", 5.0)
	show_tv(a, "Tanic speaks and somebody knocks")
	play(a, [["press", JOY_BUTTON_X], ["frames", 5]])
	show_tv(a, "X")
	play(a, [["press", MENU], ["frames", 5]])
	show_tv(a, "Menu")
	play(a, [["press", A], ["frames", 10]])
	expect(b, "Bea joined the world.", 8.0)
	show_tv(a, "let in")
	for i in 8:
		if me(a).speaks == 0:
			break
		play(a, [["press", JOY_BUTTON_X], ["frames", 10]])
		show_tv(a, "X")


## Step 9: blows taken, dodged and parried by the friend, and what the host's television makes of it.
func _probe_defend(_args: Dictionary) -> void:
	var c := consoles(["Ash", "Bea"], ["named", "knife"])
	var a := c[0]
	var b := c[1]
	in_together(a, b)
	play(b, [["walk", Vector3(-1.0, 0, -28), 1.5, 30.0, true]])
	for how: String in ["take", "dodge", "parry"]:
		var hp := [me(a).hp, me(b).hp]
		play(b, [["defend", how, 5]], 60.0)
		OS.delay_msec(300)
		print("  %s: Bea's health changed by %s; Bea %.0f -> %.0f, on Ash's television %.0f, Ash %.0f -> %.0f" % [how, b.ask(["felt"]), hp[1], me(b).hp, who(a.see(), "Bea").hp, hp[0], me(a).hp])
	show_tv(a, "after the blows")


## Pictures of Ash's television, for looking at: godot under xvfb-run, without --headless for that one game only.
##   -- shoot=menus,play shots=/absolute/folder
func _shoot(args: Dictionary) -> void:
	var parts := str(args.shoot).split(",")
	var c := consoles(["Ash", "Bea", "Cole"], ["named", "knife"], true, "", args.shots)
	var a := c[0]
	var b := c[1]
	var d := c[2]
	in_together(a, b)
	if parts.has("play"):
		play(b, [["walk", Vector3(0.6, 0, 17.5), 0.5, 10.0], ["face", Vector3(-1.5, 0, 22.0)]])
		play(b, [["press", JOY_BUTTON_DPAD_UP, JOY_BUTTON_LEFT_SHOULDER], ["choose", "Follow me."]])
		play(a, [["press", JOY_BUTTON_DPAD_UP, JOY_BUTTON_LEFT_SHOULDER], ["choose", "Hello!"]])
		play(a, [["shot", "g1_beside"]], 100.0)
		var tanic: Vector3 = a.ask(["where_is_tanic"])
		play(a, [["walk", Vector3(1.6, 0, 16.6), 0.6, 10.0], ["press", JOY_BUTTON_X], ["frames", 5], ["press", B]])
		b.ask(["play", [["walk", tanic + Vector3(2.0, 0, 1.0), 0.8, 20.0], ["face", tanic]]])
		play(a, [["walk", tanic, 1.8, 20.0], ["press", JOY_BUTTON_X], ["frames", 5]])
		knock(d)
		play(a, [["shot", "g2_talk_knock"]], 100.0)
		play(d, [["press", A]]) # Give up
		play(a, [["press", JOY_BUTTON_X], ["frames", 20], ["press", JOY_BUTTON_X], ["frames", 20], ["press", JOY_BUTTON_X], ["frames", 20]])
		for x: Console in [a, b]:
			x.ask(["play", [["walk", Vector3(-1.0, 0, 2), 2.0, 30.0, true], ["walk", Vector3(-1.0, 0, -28), 2.0, 30.0, true]]])
		finish(a)
		finish(b)
		b.ask(["play", [["fight", 12.0]]])
		play(a, [["fight", 3.5], ["shot", "g3_fight"]], 100.0)
		finish(b)
		for x: Console in [a, b]:
			x.ask(["play", [["walk", Vector3(-1.0, 0, -40), 2.0, 30.0, true], ["walk", Vector3(-4.0, 0, -52), 2.0, 20.0]]])
		finish(a)
		finish(b)
		b.ask(["play", [["fight", 14.0]]])
		a.ask(["play", [["fight", 5.0]]])
		knock(d)
		finish(a)
		play(b, [["press", JOY_BUTTON_DPAD_UP, JOY_BUTTON_LEFT_SHOULDER], ["choose", "Help!"]])
		play(a, [["shot", "g4_boss_knock"]], 100.0)
		play(d, [["press", A]])
	if parts.has("menus"):
		a.ask(["battery", false])
		OS.delay_msec(300)
		show_tv(a, "the battery is flat")
		play(a, [["shot", "m1_lost"]], 100.0)
		a.ask(["battery", true])
		play(a, [["press", B], ["press", MENU], ["choose", "Play together"], ["choose", "Advanced"]])
		if me(d).screen == "":
			play(d, [["press", MENU], ["choose", "Play together"]])
		reads(d, "Ash's Realm", 10.0)
		play(d, [["choose", "Ash's Realm"], ["frames", 10]])
		show_tv(a, "Cole knocks, Ash is at Advanced")
		play(a, [["shot", "m2_advanced_knock"]], 100.0)
		d.ask(["leave"])
		play(a, [["press", B], ["press", B], ["frames", 10]])
		show_tv(a, "the pause menu")
		a.ask(["cut"])
		OS.delay_msec(200)
		show_tv(a, "the network went away")
		play(a, [["shot", "m3_network"]], 100.0)
