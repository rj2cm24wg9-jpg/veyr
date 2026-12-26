extends Node
## What one console does on the way through the beginning of the game, frame by frame: the whole game, as it starts for a
## player, led through the things that happen there for the first time. Godot is the primary game, and the Xbox comes first.
##
##   godot --headless --path native-godot --fixed-fps 60 res://tests/perf/measure/one_console.tscn -- [what=...] [...]
##                     not drawn: how long each frame holds the main thread. Half a minute
##   what=functions    not drawn: the functions that the longest frame of each step was spent in
##   xvfb-run -a -s "-screen 0 2560x1440x24" godot --path native-godot --fixed-fps 60 res://tests/perf/measure/one_console.tscn -- [...]
##                     drawn, small: programs made for the graphics card and by what, resources, memory
##   what=places       drawn as large as a console draws: the heaviest view of each place
##   what=who          drawn, small: whose draw calls and triangles they are at Cookie's ring, the heaviest place
##   more:  preset=performance|balanced|quality   size=2560x1440 (what a Series X draws)   at="Cookie's ring"   out=/a/file.json
##
## The counts are the same on any card of that kind. The times are this processor's, for scripts, physics and scene: they
## compare a run with a run, never with a console. Nothing here says a frame rate.
## Not drawn, a frame would be over in a moment, and work given to other threads would come back a dozen frames late, or be
## done over again by a main thread that gave up on them. So each frame gets the sixtieth of a second it has on a console.
## The game makes its picture smaller and its land coarser when frames are late, which a software card always is. Both are
## held still here, so that what is counted is the preset and not the slowness of this machine.

const SMALL := Vector2i(320, 180)
const FRAME := 1000000 / 60 ## microseconds
const HILLS := Vector2(12, 150) ## out in the land, on the web game's map
const MADE: Array[Performance.Monitor] = [Performance.PIPELINE_COMPILATIONS_CANVAS, Performance.PIPELINE_COMPILATIONS_MESH,
	Performance.PIPELINE_COMPILATIONS_SURFACE, Performance.PIPELINE_COMPILATIONS_DRAW, Performance.PIPELINE_COMPILATIONS_SPECIALIZATION]

var _args := {}
var _drawn := DisplayServer.get_name() != "headless"
var _folder := "user://one_console_%d" % OS.get_process_id()
var _steps: Array[Dictionary] = []
var _now: Dictionary = {}
var _was := 0
var _from := 0
var _had := PackedInt32Array([0, 0, 0, 0, 0])
var _failed := false
var main: Main


func _ready() -> void:
	for a in OS.get_cmdline_user_args():
		_args[a.get_slice("=", 0)] = a.get_slice("=", 1)
	process_priority = -100000 # first of all, so that what lies between two counts is one frame, whole
	process_mode = Node.PROCESS_MODE_ALWAYS
	if _args.get("what", "") == "functions":
		await _functions()
		get_tree().quit()
		return
	while EngineDebugger.is_active() and not EngineDebugger.is_profiling("servers"):
		await get_tree().process_frame
	# never the player's own save and options
	SaveGame.folder = _folder
	Settings.file = _folder + ".cfg"
	Settings.read()
	Settings.put("preset", _args.get("preset", "performance"))
	Sound.set("_unpaced", false) # its wait for the mixer is for frames shorter than ours
	Perf.set_process(false)
	Perf.set_picture(1.0)
	get_window().size = SMALL
	await get_tree().process_frame
	_was = _clock()
	_begin("the world is put together")
	main = (load("res://scenes/main.tscn") as PackedScene).instantiate() as Main
	add_child(main)
	main.world.wilds.governed = false
	await get_tree().process_frame
	match _args.get("what", ""):
		"places":
			await _places()
		"who":
			await _who()
		_:
			await _route()
	_end()
	if not EngineDebugger.is_active():
		_tell()
	if DirAccess.dir_exists_absolute(_folder):
		for f in DirAccess.get_files_at(_folder):
			DirAccess.remove_absolute(_folder.path_join(f))
		DirAccess.remove_absolute(_folder)
	DirAccess.remove_absolute(Settings.file)
	get_tree().quit(1 if _failed else 0)


# ------------------------------------------------------------------ counting

## Microseconds. Not drawn, by the clock on the wall, so that waiting for another thread counts. Drawn by a software card the
## main thread mostly waits for that card: there it is the time that it was on a processor, by the kernel's own count.
func _clock() -> int:
	if not _drawn:
		return Time.get_ticks_usec()
	OS.delay_usec(1) # the count is brought up to date when a thread rests, else only every few milliseconds
	var f := FileAccess.open("/proc/self/schedstat", FileAccess.READ)
	return int(f.get_line().get_slice(" ", 0)) / 1000 if f else Time.get_ticks_usec()


func _process(_dt: float) -> void:
	if not _now.is_empty() and not EngineDebugger.is_active(): # watched, the engine's profiler counts
		_now.cost.append((_clock() - _was) / 1000.0)
		for i in MADE.size():
			var n := int(Performance.get_monitor(MADE[i]))
			if n > _had[i]:
				_now.made[i] += n - _had[i]
				_had[i] = n
	if not _drawn:
		_rest()
	_was = _clock()


func _rest() -> void:
	OS.delay_usec(maxi(1, _from + FRAME - Time.get_ticks_usec()))
	_from = Time.get_ticks_usec()


func _begin(what: String) -> void:
	_end()
	print("STEP ", what) # --verbose tells every file that is read: which step it was in is told by this line
	if EngineDebugger.is_active():
		EngineDebugger.send_message("one_console:step", [what])
	_now = {"name": what, "cost": PackedFloat32Array(), "made": [0, 0, 0, 0, 0]}


func _end() -> void:
	if _now.is_empty():
		return
	if not _now.cost.is_empty(): # else it was over before a frame was
		_now.merge(seen())
		_steps.append(_now)
	_now = {}


## What the last picture asked of the graphics card, and what is held.
func seen() -> Dictionary:
	var out := {
		"static_mb": OS.get_static_memory_usage() / 1048576.0, "nodes": int(Performance.get_monitor(Performance.OBJECT_NODE_COUNT)),
		"textures_mb": Performance.get_monitor(Performance.RENDER_TEXTURE_MEM_USED) / 1048576.0,
		"buffers_mb": Performance.get_monitor(Performance.RENDER_BUFFER_MEM_USED) / 1048576.0,
	}
	var view := get_viewport().get_viewport_rid()
	for pass_: Array in [["seen", RenderingServer.VIEWPORT_RENDER_INFO_TYPE_VISIBLE], ["shadow", RenderingServer.VIEWPORT_RENDER_INFO_TYPE_SHADOW], ["hud", RenderingServer.VIEWPORT_RENDER_INFO_TYPE_CANVAS]]:
		out[pass_[0]] = [RenderingServer.viewport_get_render_info(view, pass_[1], RenderingServer.VIEWPORT_RENDER_INFO_DRAW_CALLS_IN_FRAME),
			RenderingServer.viewport_get_render_info(view, pass_[1], RenderingServer.VIEWPORT_RENDER_INFO_PRIMITIVES_IN_FRAME),
			RenderingServer.viewport_get_render_info(view, pass_[1], RenderingServer.VIEWPORT_RENDER_INFO_OBJECTS_IN_FRAME)]
	return out


func _tell() -> void:
	print("%-34s %6s %6s %6s %6s %6s | %4s %4s %4s %4s %4s | %5s %5s %5s %8s %8s | %6s %6s %6s %6s" % [Settings.preset_name(), "frames", "middle", "1 in100", "worst", "all",
		"2D", "mesh", "surf", "draw", "spec", "seen", "shade", "HUD", "tri seen", "tri shade", "tex MB", "buf MB", "own MB", "nodes"])
	for s in _steps:
		var c: PackedFloat32Array = s.cost.duplicate()
		c.sort()
		var all := 0.0
		for v in c:
			all += v
		print("%-34s %6d %6.2f %6.2f %6.1f %6.0f | %4d %4d %4d %4d %4d | %5d %5d %5d %8d %8d | %6.0f %6.0f %6.0f %6d" % ([s.name, c.size(), c[c.size() / 2], c[int(c.size() * 0.99)], c[-1], all]
			+ s.made + [s.seen[0], s.shadow[0], s.hud[0], s.seen[1], s.shadow[1], s.textures_mb, s.buffers_mb, s.static_mb, s.nodes]))
	print("times are milliseconds of this processor; ", "drawn by " + RenderingServer.get_video_adapter_name() if _drawn else "nothing was drawn")
	if _args.has("out"):
		var f := FileAccess.open(_args.out, FileAccess.WRITE)
		f.store_string(JSON.stringify({"preset": Settings.preset_name(), "card": RenderingServer.get_video_adapter_name(), "size": str(get_window().size), "steps": _steps}))


# ------------------------------------------------------------------ playing

func _frames(n: int) -> void:
	for i in n:
		await get_tree().process_frame


func _axis(a: JoyAxis, value: float) -> void:
	var e := InputEventJoypadMotion.new()
	e.axis = a
	e.axis_value = value
	Input.parse_input_event(e)


## On the ground there, whatever land the game has by then.
func _put(at: Vector3, way: Vector3) -> void:
	main.player.global_position = Vector3(at.x, maxf(at.y, maxf(main.world.wilds.shape.height(at.x, at.z), 0.0) + 0.1), at.z)
	main.player.velocity = Vector3.ZERO
	main.player.face(way)


## So many frames of something; twice as many where none has to be drawn. `doing` may say that the game would not.
func _step(what: String, n: int, doing := Callable()) -> void:
	_begin(what)
	if doing.is_valid():
		_must(doing.call() != false)
	await _frames(n if _drawn else n * 2)


## A step that did not do what its name says must not be read as a cheap one.
func _must(happened: bool) -> void:
	if not happened:
		_failed = true
		push_error("this did not happen: " + _now.get("name", ""))


func _lifted() -> void:
	_begin("the curtain, till it has gone")
	await _until(func() -> bool: return main.get_node_or_null("Curtain") == null, 900)


func _until(what: Callable, most: int) -> void:
	for i in most:
		if what.call():
			return
		await get_tree().process_frame
	_must(false)


## Everything here is the game's own: its screens, its people, its blows. Only the walk between them is left out.
func _route() -> void:
	var p := main.player
	var w := main.world
	await _lifted()
	await _step("standing where a journey begins", 12)
	await _step("once round", 24, func() -> void: _axis(JOY_AXIS_RIGHT_X, 1.0))
	_axis(JOY_AXIS_RIGHT_X, 0.0)
	await _step("reading the noticeboard", 6, func() -> bool:
		_put(w.board + Vector3(-1.2, 0, 2.4), Vector3(0.6, 0, -1))
		main._near().act.call()
		return main.hud.screen == "board")
	main.show_screen("")
	await _step("Tanic speaks", 6, func() -> bool:
		_put(w.tanic + Vector3(-2.4, 0, 1.4), Vector3(1, 0, -0.5))
		main._near().act.call()
		return not main._lines.is_empty())
	while not main._lines.is_empty():
		main._next_line()
	await _step("picking up a flint", 10, func() -> bool:
		for n in w.nodes:
			if n.item == "mat_flint":
				_put(n.global_position + Vector3(0.6, 0, 1.9), Vector3(-0.3, 0, -1))
				break
		main._near().act.call()
		return p.bag.count_of("mat_flint") > 0)
	var knife := FirstLoop.recipe()
	for i: Dictionary in knife.inputs:
		p.bag.add(i.id, int(i.n))
	await _step("crafting page", 6, main.show_screen.bind("craft"))
	await _step("the first knife made", 8, func() -> bool:
		main._on_crafted(knife)
		return p.bag.count_of(knife.out) > 0)
	await _step("paid by Tanic", 10, func() -> bool:
		_put(w.tanic + Vector3(-2.4, 0, 1.4), Vector3(1, 0, -0.5))
		main._near().act.call()
		while not main._lines.is_empty():
			main._next_line()
		return p.progress.marks.has("ember"))
	for page: String in ["bag", "journal", "pause", "options", "controls", "credits"]:
		await _step("page: " + page, 4, main.show_screen.bind(page))
	main.show_screen("")
	await _step("back in play", 6)
	await _step("a blow in the air", 14, func() -> void: Pad.send("attack", true))
	_must(p._swing > 0.0)
	Pad.send("attack", false)
	var foe: SliceFoe
	for f: SliceFoe in get_tree().get_nodes_in_group("foes"):
		if f.kind == "goblin" and f.boss_id == "":
			foe = f
			break
	await _step("a goblin comes", 16, func() -> void:
		_put(foe.global_position + Vector3(0, 0.1, 6), Vector3.FORWARD)
		p.hp = p.progress.max_hp())
	_must(foe.state != SliceFoe.IDLE)
	await _step("a goblin is struck, and falls", 20, func() -> bool:
		_put(foe.global_position + Vector3(0, 0.1, 1.2), Vector3.FORWARD)
		for i in 12:
			if foe.alive():
				p.strike()
		return not foe.alive())
	await _step("the ember is thrown", 14, func() -> bool:
		p.mana = p.progress.max_mana()
		return p.cast_ember())
	await _step("struck, and guarding", 10, func() -> bool:
		var how := p.take_hit(5, p.global_position + p.forward())
		Pad.send("block", true)
		return how == "hit")
	Pad.send("block", false)
	var hill := GameData.from_web(Hearthfen.DIG_AT.x, Hearthfen.DIG_AT.y)
	await _step("before the copper hill", 8, func() -> bool:
		_put(hill + Vector3(12.5, 0.6, 0), Vector3.LEFT)
		if not p.holding_pick():
			p.swap()
		return p.holding_pick())
	_begin("digging, twelve blows")
	for i in 12:
		_must(p.mine(hill + Vector3(11.5 - i * 0.25, 1.3 + 0.5 * (i % 3), 0.6 * (i % 2)), Vector3.RIGHT).get("changed", false))
		await _frames(2 if _drawn else 26)
	await _step("inside, in first person", 10, func() -> void: p.set_first_person(true))
	p.set_first_person(false)
	if p.holding_pick():
		p.swap()
	_begin("running out over the hills")
	_put(GameData.from_web(HILLS.x, HILLS.y), Vector3.FORWARD)
	var from := p.global_position
	Pad.send("sprint", true)
	_axis(JOY_AXIS_LEFT_Y, -1.0)
	await _frames(40 if _drawn else 300)
	_must(p.global_position.distance_to(from) > 3.0)
	_axis(JOY_AXIS_LEFT_Y, 0.0)
	Pad.send("sprint", false)
	await _step("Cookie wakes", 24, func() -> void:
		_put(w.ring + Vector3(0.6, 0.1, 5.5), Vector3.FORWARD)
		p.hp = p.progress.max_hp())
	_must(main.boss != null and main.boss.state != SliceFoe.IDLE)
	_begin("the fight with Cookie")
	for i in 5 if _drawn else 12:
		p.hp = p.progress.max_hp()
		p.stamina = 100.0
		if main.boss and main.boss.alive():
			_put(main.boss.global_position + Vector3(0, 0.1, 1.6), Vector3.FORWARD)
			p.strike()
		await _frames(8 if _drawn else 20)
	_must(main.boss != null and main.boss.hp < main.boss.max_hp)
	await _step("the hero falls", 12, func() -> bool:
		p.take_hit(9999, p.global_position + p.forward())
		return p.hp <= 0.0)
	await _step("a save is written", 4, func() -> bool: return main.save() == OK)


# ------------------------------------------------------------------ places

const ROUND := 8 ## ways to look from each place


func _stood() -> Dictionary[String, Vector3]:
	var w := main.world
	return {"where a journey begins": w.spawn, "the middle of the village": Vector3(-1.5, 0.1, 6), "the village's south gate": Vector3(-1.5, 0.1, 27),
		"the copper hill": GameData.from_web(Hearthfen.DIG_AT.x, Hearthfen.DIG_AT.y) + Vector3(17.5, 0.1, 5), "Cookie's ring": w.ring + Vector3(0.6, 0.1, 5.5),
		"out in the hills": GameData.from_web(HILLS.x, HILLS.y)}


func _land(at: Vector3) -> void:
	_put(at, Vector3.FORWARD)
	await _frames(2)
	await _until(func() -> bool: return main.world.wilds.is_settled, 600)


## The way to look that asks for the most draw calls. They are the same in a picture of any size, so it is found in a small one.
func _heaviest(at: Vector3) -> Vector3:
	var most := 0
	var way := Vector3.FORWARD
	for i in ROUND:
		var to := Vector3.FORWARD.rotated(Vector3.UP, TAU * i / ROUND)
		_put(at, to)
		await _frames(3)
		var s := seen()
		if s.seen[0] + s.shadow[0] > most:
			most = s.seen[0] + s.shadow[0]
			way = to
	return way


## What each place asks of the graphics card, once all of its land is there. Triangles follow the size of the picture.
func _places() -> void:
	await _lifted()
	main.player.controls = false
	var size: PackedStringArray = _args.get("size", "1920x1080").split("x")
	var at := _stood()
	for place in at:
		get_window().size = SMALL
		_begin("finding: " + place)
		await _land(at[place])
		var way := await _heaviest(at[place])
		get_window().size = Vector2i(int(size[0]), int(size[1]))
		_begin(place)
		_put(at[place], way)
		await _frames(3)


## Whose they are: each part is taken out of the picture in turn, and counted against the picture just before.
func _who() -> void:
	await _lifted()
	main.player.controls = false
	var parts: Dictionary[String, Array] = {}
	for from: Node in [main, main.world, main.story]:
		for n in from.get_children():
			if (n is Node3D or n is CanvasLayer) and n.visible and not n in [main.world, main.story]:
				var id: String = (n.get_script() as Script).get_global_name() if n.get_script() else StringName(n.get_class())
				parts.get_or_add("%s of %s" % [id, from.name], []).append(n)
	for place: String in [_args.get("at", "Cookie's ring")]:
		_begin("who, " + place)
		await _land(_stood()[place])
		_put(_stood()[place], await _heaviest(_stood()[place]))
		await _frames(4)
		var rows: Array[Array] = []
		for id in parts:
			var all := seen()
			for n: Node in parts[id]:
				n.visible = false
			await _frames(3)
			var s := seen()
			rows.append([all.seen[0] - s.seen[0], all.shadow[0] - s.shadow[0], all.hud[0] - s.hud[0], all.seen[1] - s.seen[1], all.shadow[1] - s.shadow[1], id, parts[id].size()])
			for n: Node in parts[id]:
				n.visible = true
			await _frames(3)
		rows.sort_custom(func(a: Array, b: Array) -> bool: return a[0] + a[1] + a[2] > b[0] + b[1] + b[2])
		var e := seen()
		print("WHO %s: seen, shade, HUD, triangles seen, triangles shade" % place)
		for r in [[e.seen[0], e.shadow[0], e.hud[0], e.seen[1], e.shadow[1], "all of it", 1]] + rows:
			if r[0] or r[1] or r[2]:
				print("WHO   %-40s %5d %5d %5d %8d %8d" % (["%s, %d" % [r[5], r[6]]] + r.slice(0, 5)))


# --------------------------------------------------------------- functions

## The route again in a second game, which tells this one by the engine's own profiler what each frame's scripts did. Being
## watched makes every call dearer: this says where the time goes, not how much of it there is. "main" is the main thread;
## the functions are those of all threads together, and the land is made on others.
func _functions() -> void:
	var door := TCPServer.new()
	door.listen(0, "127.0.0.1")
	var words: PackedStringArray = ["--headless", "--path", ProjectSettings.globalize_path("res://"), "--fixed-fps", "60",
		"--remote-debug", "tcp://127.0.0.1:%d" % door.get_local_port(), scene_file_path, "--", "preset=" + _args.get("preset", "performance")]
	OS.create_process(OS.get_executable_path(), words)
	while not door.is_connection_available():
		await get_tree().process_frame
	var line := door.take_connection()
	var names := {}
	var steps: Array[Dictionary] = []
	var asked := false
	while line.get_status() == StreamPeerTCP.STATUS_CONNECTED:
		if line.get_available_bytes() < 4:
			await get_tree().process_frame
			line.poll()
			continue
		var m: Variant = bytes_to_var(line.get_data(line.get_u32())[1])
		if not asked:
			asked = true
			line.put_var(["profiler:servers", m[1], [true, [512, false]]])
		match m[0]:
			"servers:function_signature":
				var bits: PackedStringArray = str(m[2][0]).split("::")
				names[m[2][1]] = bits[0].get_file() + " " + bits[-1].get_slice(".", bits[-1].get_slice_count(".") - 1)
			"one_console:step":
				steps.append({"name": m[2][0], "main": 0.0, "each": {}, "all": {}, "frames": 0})
			"servers:profile_frame" when not steps.is_empty():
				_note(steps[-1], m[2], names)
	print("%-34s %6s   %s" % ["the longest frame of each step", "main", "the functions it was in, ms"])
	for s in steps:
		print("%-34s %6.1f   %s" % [s.name, s.main, ",  ".join(_most(s.each, 1.0, 5))])
	for s in steps:
		if s.name in ["running out over the hills", "the fight with Cookie"]:
			print("every frame, %s:  %s" % [s.name, ",  ".join(_most(s.all, s.frames, 12))])


## A frame as servers_debugger.cpp sends it: six numbers, the servers' own lists, then five numbers for each function.
func _note(s: Dictionary, f: Array, names: Dictionary) -> void:
	var at := 7
	for i in f[6]:
		at += 2 + f[at + 1]
	var each := {}
	for i in range(at + 1, at + 1 + f[at], 5):
		each[names[f[i]]] = f[i + 2] * 1000.0
	var main_ms: float = (f[2] + f[3]) * 1000.0 - each.get("one_console.gd _rest", 0.0)
	each.erase("one_console.gd _rest")
	for id: String in each:
		s.all[id] = s.all.get(id, 0.0) + each[id]
	s.frames += 1
	if main_ms > s.main:
		s.main = main_ms
		s.each = each


## The dearest first.
func _most(each: Dictionary, over: float, n: int) -> PackedStringArray:
	var ids := each.keys()
	ids.sort_custom(func(a: String, b: String) -> bool: return each[a] > each[b])
	return PackedStringArray(ids.slice(0, n).map(func(id: String) -> String: return "%s %.2f" % [id, each[id] / over]))
