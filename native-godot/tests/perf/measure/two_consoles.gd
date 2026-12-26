extends Node
## What playing together costs: two whole games, each in a process of its own, joined over real sockets. For every scene it
## tells what the main thread did for each frame, and what went over the wire. The time is the kernel's own count for that
## thread, so whatever else this machine does is not in it. It is this processor's time and nobody else's: compare a run
## with a run, never with a console. Drawing is not in it either (there is no graphics card here).
##   godot --headless --path native-godot res://tests/perf/measure/two_consoles.tscn -- [scene ...] [out=/a/file.json]
## Scenes: alone join walk dig fight save home. All of them, in that order, when none is named.
## tests/perf/measure/packed.sh does the same with the pack the Xbox package holds and a release build of the engine.

const SCENES: Array[String] = ["alone", "join", "walk", "dig", "fight", "save", "home"]
const RIDE: Array[Vector2] = [Vector2(400, 0), Vector2(300, 350), Vector2(-350, 300), Vector2(-400, -250), Vector2(0, 0)]
const ON_ASKING: Array[String] = ["long"] ## what an evening leaves in memory; a minute by itself
const SECONDS := 6.0

var _server := TCPServer.new()
var _port := 0
var args := {} ## what was asked for on the command line
var _host: Far
var _guest: Far
var _rows: Array[Dictionary] = []


## A console, seen from here.
class Far:
	extends RefCounted
	var name := ""
	var pid := 0
	var line: PacketPeerStream
	var folder := ""

	func ask(what: Array) -> Variant:
		tell(what)
		return answer()

	func tell(what: Array) -> void:
		line.put_var(what)

	func answer() -> Variant:
		var end := Time.get_ticks_msec() + 30000
		while Time.get_ticks_msec() < end:
			(line.stream_peer as StreamPeerTCP).poll()
			if line.get_available_packet_count() > 0:
				return line.get_var()
			OS.delay_msec(2)
		push_error("%s does not answer" % name)
		return null


func _ready() -> void:
	for a in OS.get_cmdline_user_args():
		args[a.get_slice("=", 0)] = a.get_slice("=", 1)
	if args.has("console"):
		var c := MeasuredConsole.new()
		add_child(c)
		c.begin(args)
		return
	_server.listen(0, "127.0.0.1")
	_port = 20000 + (OS.get_process_id() * 7) % 20000
	_host = _start("Ash")
	_guest = _start("Bea")
	var wanted := (SCENES + ON_ASKING).filter(func(s: String) -> bool: return args.has(s))
	for s: String in wanted if wanted else SCENES:
		call("_scene_" + s)
	for c: Far in [_host, _guest]:
		c.line.stream_peer.disconnect_from_host()
	OS.delay_msec(300)
	for c: Far in [_host, _guest]:
		if OS.is_process_running(c.pid):
			OS.kill(c.pid)
		_sweep(c.folder)
	if _rows:
		print("%-22s %7s %6s %6s %6s %6s %5s %5s %8s %8s %6s" % ["", "frames", "middle", "1 in 20", "1 in 100", "worst", ">4ms", ">8ms", "out B/s", "in B/s", "pkt/s"])
	for r in _rows:
		print("%-22s %7d %6.2f %6.2f %8.2f %6.1f %5d %5d %8d %8d %6d" % [r.name, r.frames, r.p50, r.p95, r.p99, r.worst, r.over4, r.over8, r.up, r.down, r.packets])
	if args.has("out"):
		var f := FileAccess.open(args.out, FileAccess.WRITE)
		f.store_string(JSON.stringify(_rows, "\t"))
	get_tree().quit()


func _start(name_: String, drawn := false) -> Far:
	var c := Far.new()
	c.name = name_
	c.folder = "user://perf_%d_%s" % [OS.get_process_id(), name_]
	_sweep(c.folder)
	var with: Array = ["--rendering-driver", "vulkan", "--resolution", "640x360"] if drawn else ["--headless"]
	if OS.has_feature("editor"): # a packed game begins with this scene, see packed.sh
		with.append_array(["--path", ProjectSettings.globalize_path("res://"), scene_file_path])
	with.append_array(["--", "console", "name=" + name_, "folder=" + c.folder, "port=%d" % _port, "find=%d" % (_port + 1), "line=%d" % _server.get_local_port()])
	c.pid = OS.create_process(OS.get_executable_path(), with, false)
	var end := Time.get_ticks_msec() + 60000
	while not _server.is_connection_available() and Time.get_ticks_msec() < end:
		OS.delay_msec(10)
	c.line = PacketPeerStream.new()
	c.line.input_buffer_max_size = 1 << 22
	c.line.output_buffer_max_size = 1 << 22
	c.line.stream_peer = _server.take_connection()
	print("%s: %s" % [name_, c.ask(["started"])])
	return c


func _sweep(folder: String) -> void:
	if not DirAccess.dir_exists_absolute(folder):
		return
	for f in DirAccess.get_files_at(folder):
		DirAccess.remove_absolute(folder.path_join(f))
	DirAccess.remove_absolute(folder)
	DirAccess.remove_absolute(folder + ".cfg")


## Both at once, for so long, while `doing` goes on.
func _measure(name_: String, seconds := SECONDS, doing := Callable()) -> void:
	for c: Far in [_host, _guest]:
		c.ask(["watch"])
	if doing.is_valid():
		doing.call()
	OS.delay_msec(int(seconds * 1000))
	for c: Far in [_host, _guest]:
		var r: Dictionary = c.ask(["watched"])
		r.name = "%s, %s" % [name_, "host" if c == _host else "guest"]
		_rows.append(r)


func _until(c: Far, holds: Callable, what := "see", last := true) -> void:
	var end := Time.get_ticks_msec() + 20000
	while Time.get_ticks_msec() < end:
		if holds.call(c.ask([what])):
			return
		OS.delay_msec(25)
	if last:
		push_error("%s never got there" % c.name)


func _together() -> void:
	if (_guest.ask(["see"]) as Dictionary).arrived:
		return
	_host.ask(["open"])
	_guest.ask(["join", "127.0.0.1:%d" % _port])
	_until(_host, func(d: Dictionary) -> bool: return not d.asking.is_empty())
	_host.ask(["allow", true])
	_until(_guest, func(d: Dictionary) -> bool: return d.arrived)


func _scene_alone() -> void:
	_measure("alone")


## The hill is dug first, as it is when somebody has played for a while.
func _scene_join() -> void:
	_host.ask(["worn_hill", 400])
	OS.delay_msec(3000)
	_measure("joining", 3.0, _together)
	_measure("together, standing")


func _scene_walk() -> void:
	_together()
	_measure("both running", SECONDS, func() -> void:
		for c: Far in [_host, _guest]:
			c.ask(["run", true]))
	for c: Far in [_host, _guest]:
		c.ask(["run", false])


func _scene_dig() -> void:
	_together()
	_measure("both digging", SECONDS, func() -> void:
		_host.ask(["dig_on", -3.0])
		_guest.ask(["dig_on", 3.0]))
	for c: Far in [_host, _guest]:
		c.ask(["dig_on", INF])
	OS.delay_msec(500)


func _scene_fight() -> void:
	_together()
	_measure("both fighting", SECONDS, func() -> void:
		for c: Far in [_host, _guest]:
			c.ask(["fight_on", true]))
	for c: Far in [_host, _guest]:
		c.ask(["fight_on", false])


func _scene_save() -> void:
	_measure("saving", 2.0, func() -> void:
		for c: Far in [_host, _guest]:
			c.ask(["save_now"]))


## The guest comes and goes eight times, and each time both run, dig, fight, look into every page and save, or only what
## `doing=` names (`ride` as well: far over the land and back). What is held after the first rounds should be held after the last.
func _scene_long() -> void:
	var doing := str(args.get("doing", "run,dig_on,fight_on,pages,save,leave")).split(",")
	print("%-6s %50s   %50s" % ["round", "host: MB of the system, KB of its own, objects, nodes, lost, things", "guest"])
	for i in 8:
		_together()
		for what: String in ["run", "dig_on", "fight_on"]:
			if not doing.has(what):
				continue
			_host.ask([what, -3.0 if what == "dig_on" else true])
			_guest.ask([what, 3.0 if what == "dig_on" else true])
			OS.delay_msec(1200)
			for c: Far in [_host, _guest]:
				c.ask([what, INF if what == "dig_on" else false])
		if doing.has("ride"):
			for at: Vector2 in RIDE:
				for c: Far in [_host, _guest]:
					c.ask(["away_at", at.x, at.y])
				OS.delay_msec(900)
		for page: String in ["bag", "craft", "journal", "pause", "options", "together", ""] if doing.has("pages") else []:
			for c: Far in [_host, _guest]:
				c.ask(["screen", page])
			OS.delay_msec(60)
		if doing.has("save"):
			for c: Far in [_host, _guest]:
				c.ask(["save_now"])
		if doing.has("leave"):
			_guest.ask(["leave"])
			_until(_guest, func(d: Dictionary) -> bool: return not d.arrived)
		OS.delay_msec(1200)
		print("%-6d %50s   %50s" % [i + 1, _host.ask(["held"]), _guest.ask(["held"])])


func _scene_home() -> void:
	_together()
	_measure("the guest goes home", 3.0, func() -> void: _guest.ask(["leave"]))
