class_name MeasuredConsole
extends TestConsole
## A console of the net tests that also counts what its main thread did for each frame, and what went over the wire.

var _cost: Array[float] = []
var _was := 0
var _on := false
var _since := 0
var _load := 0.0
var _held := 0.0
var _dig_along := INF
var _dig_wait := 0.0
var _dig_n := 0
var _fighting := false
var _fight_wait := 0.0


func begin(args: Dictionary) -> void:
	var before := _busy()
	var clock := Time.get_ticks_usec()
	super(args)
	_load = (_busy() - before) / 1.0e6
	_held = (Time.get_ticks_usec() - clock) / 1000.0 # with what it waits for the worker threads
	process_priority = -100000 # first of all, so that what lies between two counts is one frame, whole


## Nanoseconds this thread has been on a processor.
static func _busy() -> int:
	# the kernel says such a file is empty, so it has to be read by the line
	return int(FileAccess.open("/proc/self/schedstat", FileAccess.READ).get_line().get_slice(" ", 0))


func _process(dt: float) -> void:
	var now := _busy()
	if _on:
		_cost.append((now - _was) / 1.0e6)
	_was = now
	super(dt)
	_play(dt)


func _play(dt: float) -> void:
	var p := main.player
	if _dig_along != INF:
		_dig_wait -= dt
		if _dig_wait <= 0.0:
			_dig_wait = Player.SWING_TIME
			var hill := GameData.from_web(Hearthfen.DIG_AT.x, Hearthfen.DIG_AT.y)
			p.global_position = hill + Vector3(12.5 - _dig_n * 0.12, 0.6, _dig_along)
			p.velocity = Vector3.ZERO
			p.mine(hill + Vector3(11.5 - _dig_n * 0.12, 1.3 + 0.7 * (_dig_n % 3), _dig_along + 0.8 * (_dig_n % 2)), Vector3.RIGHT)
			_dig_n += 1
	if _fighting:
		_fight_wait -= dt
		p.hp = p.progress.max_hp()
		if _fight_wait <= 0.0:
			_fight_wait = Player.SWING_TIME
			for f: SliceFoe in get_tree().get_nodes_in_group("foes"):
				if f.alive() and not f.boss_id:
					p.global_position = f.global_position + Vector3(1.0, 0.1, 0)
					p.face(Vector3.LEFT)
					break
			p.strike()


# ------------------------------------------------------------------ what it can be asked

func started() -> String:
	return "ready after %.0f ms, %.0f of them the main thread's own work, %d MB, %d nodes" % [_held, _load, OS.get_static_memory_usage() >> 20, Performance.get_monitor(Performance.OBJECT_NODE_COUNT)]


## What this game holds now: memory as the system counts it and as the engine does (0 in a release build), objects, nodes,
## nodes in no tree, meshes and the like.
func held() -> String:
	var f := FileAccess.open("/proc/self/status", FileAccess.READ)
	var mb := 0.0
	while f and not f.eof_reached():
		var l := f.get_line()
		if l.begins_with("VmRSS"):
			mb = l.to_int() / 1024.0
			break
	return "%.1f %d %d %d %d %d" % [mb, OS.get_static_memory_usage() >> 10, Performance.get_monitor(Performance.OBJECT_COUNT), Performance.get_monitor(Performance.OBJECT_NODE_COUNT),
		Performance.get_monitor(Performance.OBJECT_ORPHAN_NODE_COUNT), Performance.get_monitor(Performance.OBJECT_RESOURCE_COUNT)]


func watch() -> void:
	_cost.clear()
	_wire()
	_since = Time.get_ticks_msec()
	_on = true


func watched() -> Dictionary:
	_on = false
	var s := (Time.get_ticks_msec() - _since) / 1000.0
	var w := _wire()
	var c := _cost.duplicate()
	c.sort()
	var n := c.size()
	return {
		"frames": n, "p50": c[n / 2], "p95": c[int(n * 0.95)], "p99": c[int(n * 0.99)], "worst": c[-1],
		"over4": c.filter(func(x: float) -> bool: return x > 4.0).size(), "over8": c.filter(func(x: float) -> bool: return x > 8.0).size(),
		"up": int(w[0] / s), "down": int(w[1] / s), "packets": int((w[2] + w[3]) / s), "memory": OS.get_static_memory_usage() >> 10,
		"costs": Array(_cost),
	}


## Bytes out, bytes in, packets out, packets in, since the last time.
func _wire() -> Array:
	if Net._enet == null or Net._enet.host == null:
		return [0, 0, 0, 0]
	var h := Net._enet.host
	return [h.pop_statistic(ENetConnection.HOST_TOTAL_SENT_DATA), h.pop_statistic(ENetConnection.HOST_TOTAL_RECEIVED_DATA),
		h.pop_statistic(ENetConnection.HOST_TOTAL_SENT_PACKETS), h.pop_statistic(ENetConnection.HOST_TOTAL_RECEIVED_PACKETS)]


## Far over the land at once; the ground there is laid while we wait.
func away_at(x: float, z: float) -> void:
	main.player.global_position = Vector3(x, main.world.wilds.shape.height(x, z) + 1.0, z)
	main.player.velocity = Vector3.ZERO


## So many swings into our own hill, all over it.
func worn_hill(times: int) -> void:
	var site := main.world.site
	var half := site.half_width()
	for i in times:
		var x := sin(i * 12.9898) * half.x * 0.6
		var z := cos(i * 78.233) * half.y * 0.6
		var top := site.field.tops[clampi(int((x + half.x) / DigField.CELL), 0, site.field.size.x - 1) + site.field.size.x * clampi(int((z + half.y) / DigField.CELL), 0, site.field.size.z - 1)]
		site.field.dig(Vector3(x + half.x, top * DigField.CELL - 0.2, z + half.y), Player.DIG_RADIUS, 9)
	site.rebuild_all()


func run(on: bool) -> void:
	walk(on)
	Pad.send("sprint", on)


func dig_on(along: float) -> void:
	_dig_along = along
	# the host hears where we stand before our first swing, as when somebody walks up to the rock
	_dig_wait = 0.4
	if along != INF:
		main.player.global_position = GameData.from_web(Hearthfen.DIG_AT.x, Hearthfen.DIG_AT.y) + Vector3(12.5, 0.6, along)


func fight_on(on: bool) -> void:
	_fighting = on


func save_now() -> void:
	main.save()
