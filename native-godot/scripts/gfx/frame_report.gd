extends CanvasLayer
## Frame times as they really were, on the machine that is running. With "frame_times" on they stand in a corner of the
## screen. They are always kept, minute by minute, in user://reports/frames.txt, so a run on the console can be read
## afterwards (Device Portal, File explorer, this app's LocalState folder).

const SHOWN := 150 ## frames in the little graph
const FILE := "user://reports/frames.txt"

## one entry for each finished minute: see Tally.line()
var minutes: PackedStringArray = []

var _tally := Tally.new()
var _last := 0
var _clock := 0.0
var _words := Label.new()
var _graph := Graph.new()
var _writing := -1


## What a stretch of frames was like. Filled a frame at a time, without making anything.
class Tally:
	var ms := PackedFloat32Array()
	var gpu := 0.0
	var draws := 0
	var triangles := 0

	func _init() -> void:
		ms.resize(0)

	func add(frame_ms: float) -> void:
		ms.append(frame_ms)

	func over(limit: float) -> int:
		var n := 0
		for m in ms:
			if m > limit:
				n += 1
		return n

	## {fps, average, slow (the longest 1 % of frames, averaged), worst, late (over a frame and a tenth), long (over 50 ms)}
	func sum(budget: float) -> Dictionary:
		if ms.is_empty():
			return {"fps": 0.0, "average": 0.0, "slow": 0.0, "worst": 0.0, "late": 0, "long": 0, "frames": 0}
		var s := ms.duplicate()
		s.sort()
		var total := 0.0
		for m in s:
			total += m
		var tail := maxi(1, s.size() / 100)
		var slow := 0.0
		for i in tail:
			slow += s[s.size() - 1 - i]
		return {"fps": 1000.0 * s.size() / total, "average": total / s.size(), "slow": slow / tail, "worst": s[s.size() - 1],
			"late": over(budget * 1.1), "long": over(50.0), "frames": s.size()}


class Graph:
	extends Control
	var ms := PackedFloat32Array()
	var at := 0
	var budget := 16.7

	func _init() -> void:
		ms.resize(SHOWN)
		custom_minimum_size = Vector2(SHOWN * 2, 60)
		mouse_filter = MOUSE_FILTER_IGNORE

	func add(m: float) -> void:
		ms[at] = m
		at = (at + 1) % SHOWN

	func _draw() -> void:
		draw_rect(Rect2(Vector2.ZERO, size), Color(0.05, 0.04, 0.07, 0.6))
		var good := PackedVector2Array()
		var bad := PackedVector2Array()
		for i in SHOWN:
			var m := ms[(at + i) % SHOWN]
			var h := minf(m / (budget * 3.0), 1.0) * size.y
			var to := good if m <= budget * 1.1 else bad
			to.append(Vector2(i * 2 + 1, size.y))
			to.append(Vector2(i * 2 + 1, size.y - h))
		if not good.is_empty():
			draw_multiline(good, Color("9fb36a"), 2.0)
		if not bad.is_empty():
			draw_multiline(bad, Color("d0523f"), 2.0)
		draw_line(Vector2(0, size.y * 2 / 3), Vector2(size.x, size.y * 2 / 3), Color(1, 1, 1, 0.4))


func _ready() -> void:
	process_mode = Node.PROCESS_MODE_ALWAYS
	layer = 90
	var box := VBoxContainer.new()
	box.set_anchors_preset(Control.PRESET_TOP_RIGHT)
	box.grow_horizontal = Control.GROW_DIRECTION_BEGIN
	box.offset_right = -64
	box.offset_top = 40
	_words.horizontal_alignment = HORIZONTAL_ALIGNMENT_RIGHT
	_words.add_theme_font_size_override("font_size", 18)
	_words.add_theme_color_override("font_outline_color", Color(0, 0, 0, 0.8))
	_words.add_theme_constant_override("outline_size", 5)
	_graph.size_flags_horizontal = Control.SIZE_SHRINK_END
	box.add_child(_words)
	box.add_child(_graph)
	add_child(box)
	visible = Settings.on("frame_times")
	Settings.changed.connect(func(k: String) -> void:
		if k == "frame_times":
			visible = Settings.on(k))
	_last = Time.get_ticks_usec()


func _exit_tree() -> void:
	if _writing != -1:
		WorkerThreadPool.wait_for_task_completion(_writing)


func _notification(what: int) -> void:
	# on a console the game is put to sleep, not closed: what is not written then is gone
	if what == NOTIFICATION_APPLICATION_PAUSED or what == NOTIFICATION_WM_CLOSE_REQUEST:
		end_minute()


func _process(dt: float) -> void:
	var now := Time.get_ticks_usec()
	var m := (now - _last) / 1000.0
	_last = now
	_tally.add(m)
	_graph.add(m)
	_clock += dt
	if visible:
		_graph.queue_redraw()
		if _clock >= 0.5:
			_clock = 0.0
			_words.text = _now()
	if _tally.ms.size() >= 60 * int(Settings.num("frame_rate")):
		end_minute()


func _budget() -> float:
	return 1000.0 / Settings.num("frame_rate")


func _gfx() -> Node:
	return get_parent().get_node_or_null(^"Gfx")


func _now() -> String:
	var recent := Tally.new()
	recent.ms = _graph.ms
	_graph.budget = _budget()
	var s := recent.sum(_budget())
	return "%.0f frames a second, %.1f ms, longest %.1f\n%s" % [s.fps, s.average, s.worst, _machine()]


func _machine() -> String:
	var g := _gfx()
	var size := get_viewport().get_visible_rect().size if get_viewport() else Vector2.ZERO
	return "graphics %.1f ms, processor %.1f + %.1f ms, picture %d %% of %dx%d\n%d draw calls, %d thousand triangles, %d MB of graphics memory" % [
		g.gpu_ms if g else 0.0, 1000.0 * (Performance.get_monitor(Performance.TIME_PROCESS) + Performance.get_monitor(Performance.TIME_PHYSICS_PROCESS)),
		g.draw_ms if g else 0.0, roundi(100.0 * g.scale) if g else 100, get_window().size.x if size else 0, get_window().size.y if size else 0,
		RenderingServer.get_rendering_info(RenderingServer.RENDERING_INFO_TOTAL_DRAW_CALLS_IN_FRAME),
		RenderingServer.get_rendering_info(RenderingServer.RENDERING_INFO_TOTAL_PRIMITIVES_IN_FRAME) / 1000,
		RenderingServer.get_rendering_info(RenderingServer.RENDERING_INFO_VIDEO_MEM_USED) / 1048576]


## Which machine this is, for the top of a report.
static func machine() -> String:
	var memory := OS.get_memory_info()
	return "Veyrmarch %s on %s %s\n%s, %s, %s\n%d processor threads, %d MB of memory free to the game\npicture: %s, %d frames a second asked for, screen at %.0f" % [
		ProjectSettings.get_setting("application/config/version", "0"), OS.get_name(), OS.get_model_name(),
		RenderingServer.get_video_adapter_name(), RenderingServer.get_current_rendering_driver_name(), RenderingServer.get_video_adapter_api_version(),
		OS.get_processor_count(), int(memory.get("available", 0)) / 1048576,
		Settings.text("graphics"), int(Settings.num("frame_rate")), DisplayServer.screen_get_refresh_rate()]


## Closes the minute under way and writes the report on another thread.
func end_minute() -> void:
	if _tally.ms.is_empty():
		return
	var s := _tally.sum(_budget())
	minutes.append("%s  %s  hour %.0f %s: %.1f fps, average %.2f ms, slowest hundredth %.1f, longest %.1f, late %d of %d, over 50 ms %d; %s; %d nodes, %d objects, shaders built in play %d" % [
		Time.get_time_string_from_system(), Game.zone, Game.hour, Game.weather, s.fps, s.average, s.slow, s.worst, s.late, s.frames, s.long,
		_machine().replace("\n", ", "), int(Performance.get_monitor(Performance.OBJECT_NODE_COUNT)), int(Performance.get_monitor(Performance.OBJECT_COUNT)),
		int(Performance.get_monitor(Performance.PIPELINE_COMPILATIONS_DRAW))])
	_tally = Tally.new()
	if _writing != -1:
		WorkerThreadPool.wait_for_task_completion(_writing)
	_writing = WorkerThreadPool.add_task(_write.bind(FILE, machine() + "\n\n" + "\n".join(minutes) + "\n"))


static func _write(to: String, text: String) -> void:
	DirAccess.make_dir_recursive_absolute(to.get_base_dir())
	var f := FileAccess.open(to, FileAccess.WRITE)
	if f:
		f.store_string(text)
