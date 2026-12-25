extends Node
## A minute and a half of play that plays itself, the same every time, and then says how each part of it ran. It answers
## the one question no test on a computer can: how fast the game is on this console. It saves nothing of the journey.
## Settings, Picture, "Measure performance" opens scenes/benchmark.tscn; B leaves when it is done.

const FrameReport := preload("res://scripts/gfx/frame_report.gd")
const FILE := "user://reports/measure.txt"

## what is measured, for how many seconds
const PARTS := [["village", 14.0], ["running", 12.0], ["digging", 16.0], ["crowd", 16.0], ["boss", 12.0], ["night_rain", 12.0]]
const NAMES := {"village": "Walking through Hearthfen", "running": "Running and turning", "digging": "Digging into the hill",
	"crowd": "A crowd of foes", "boss": "Cookie", "night_rain": "Night and rain"}

## Tests cut every part short.
static var pace := 1.0

var main: Main
var results: Array[Dictionary] = []
var done := false

var _part := -1
var _left := 0.0
var _last := 0
var _tally := FrameReport.Tally.new()
var _gpu := 0.0
var _draws := 0
var _was_saving := true
var _time := 0.0
var _sheet: CanvasLayer


func _ready() -> void:
	process_mode = Node.PROCESS_MODE_ALWAYS
	_was_saving = Main.saving
	Main.saving = false
	main = (load("res://scenes/main.tscn") as PackedScene).instantiate()
	add_child(main)
	Pad.menu.connect(_on_menu)
	await get_tree().create_timer(3.0 * pace).timeout # let the first frames, which build everything, go by
	_next()


func _exit_tree() -> void:
	Main.saving = _was_saving


func _next() -> void:
	if _part >= 0:
		var s := _tally.sum(1000.0 / Settings.num("frame_rate"))
		s.merge({"part": PARTS[_part][0], "gpu": _gpu / maxi(1, s.frames), "draws": _draws, "scale": main.systems.gfx.scale if main.systems.has("gfx") else 1.0})
		results.append(s)
	_part += 1
	_tally = FrameReport.Tally.new()
	_gpu = 0.0
	_draws = 0
	_time = 0.0
	if _part >= PARTS.size():
		_finish()
		return
	_left = PARTS[_part][1] * pace
	_begin(PARTS[_part][0])
	_last = Time.get_ticks_usec()


func _begin(part: String) -> void:
	var h := main.hero
	Pad.release_all()
	match part:
		"village":
			h.global_position = main.world.spawn + Vector3(0, 0.1, 0)
			h.face(Vector3.BACK)
		"digging":
			var hill := GameData.from_web(Hearthfen.DIG_AT.x, Hearthfen.DIG_AT.y)
			h.global_position = hill + Vector3(-11.5, 3.0, 0)
			h.face(Vector3.RIGHT)
			if not h.holding_pick():
				h.swap()
		"crowd":
			h.global_position = main.world.spawn + Vector3(0, 0.1, 18)
			if main.systems.has("spawner"):
				for i in 14:
					var a := TAU * i / 14.0
					main.systems.spawner.spawn("goblin", h.global_position + Vector3(sin(a), 0, cos(a)) * (7.0 + i % 3))
		"boss":
			h.global_position = main.world.ring + Vector3(0, 0.1, -6)
			h.face(Vector3.BACK)
		"night_rain":
			Play.hour = 23.5
			if main.systems.has("weather") and main.systems.weather.has_method("turn"):
				main.systems.weather.turn("rain")
			h.global_position = main.world.spawn + Vector3(0, 0.1, 0)
			h.face(Vector3.BACK)


func _physics_process(dt: float) -> void:
	if done or _part < 0:
		return
	_time += dt
	var h := main.hero
	h.hp = h.max_hp() # nobody dies while being measured
	h.stamina = h.max_stamina()
	match PARTS[_part][0]:
		"village":
			_stick(0.0, 0.8)
			h.look(0.35 * sin(_time * 0.7) * dt, 0)
		"running":
			_stick(0.0, 1.0)
			h.look(1.1 * sin(_time * 0.9) * dt, 0)
			if fmod(_time, 3.0) < dt:
				Pad.send("dodge", true)
				Pad.send("dodge", false)
		"digging":
			_stick(0.0, 0.5)
			h.look(0.45 * sin(_time * 1.3) * dt, 0)
			_swing(0.45)
		"crowd", "boss":
			_stick(0.0, 0.0)
			h.look(0.8 * dt, 0)
			_swing(0.5)
		"night_rain":
			_stick(0.0, 0.8)
			h.look(0.4 * sin(_time * 0.6) * dt, 0)


func _swing(every: float) -> void:
	var on := fmod(_time, every) < every * 0.5
	if on != Pad.held("attack"):
		Pad.send("attack", on)


func _stick(x: float, y: float) -> void:
	for a: Array in [[JOY_AXIS_LEFT_X, x], [JOY_AXIS_LEFT_Y, -y]]:
		var e := InputEventJoypadMotion.new()
		e.axis = a[0]
		e.axis_value = a[1]
		Input.parse_input_event(e)


func _process(_dt: float) -> void:
	if done or _part < 0:
		return
	var now := Time.get_ticks_usec()
	_tally.add((now - _last) / 1000.0)
	_last = now
	if main.systems.has("gfx"):
		_gpu += main.systems.gfx.gpu_ms
	_draws = maxi(_draws, RenderingServer.get_rendering_info(RenderingServer.RENDERING_INFO_TOTAL_DRAW_CALLS_IN_FRAME))
	_left -= get_process_delta_time()
	if _left <= 0.0:
		_next()


func _finish() -> void:
	done = true
	_stick(0, 0)
	Pad.release_all()
	Pad.mode = "menu"
	get_tree().paused = true
	var text := report()
	FrameReport._write(FILE, text)
	_show()


func report() -> String:
	var out := FrameReport.machine() + "\n\n"
	for r in results:
		out += "%s: %.1f frames a second, average %.2f ms, slowest hundredth %.1f, longest %.1f, late %d of %d, over 50 ms %d, graphics %.1f ms, picture %d %%, up to %d draw calls\n" % [
			NAMES[r.part], r.fps, r.average, r.slow, r.worst, r.late, r.frames, r.long, r.gpu, roundi(100 * r.scale), r.draws]
	return out


func _show() -> void:
	_sheet = CanvasLayer.new()
	_sheet.layer = 95
	add_child(_sheet)
	var back := ColorRect.new()
	back.color = Color("17131f")
	back.set_anchors_preset(Control.PRESET_FULL_RECT)
	_sheet.add_child(back)
	var box := VBoxContainer.new()
	box.set_anchors_preset(Control.PRESET_FULL_RECT)
	box.offset_left = 80
	box.offset_top = 48
	box.offset_right = -80
	box.offset_bottom = -48
	box.add_theme_constant_override("separation", 14)
	_sheet.add_child(box)
	_line(box, "How the game ran here", 38, Color("e0b465"))
	_line(box, FrameReport.machine(), 18, Color("b9ad9b"))
	var grid := GridContainer.new()
	grid.columns = 6
	grid.add_theme_constant_override("h_separation", 34)
	grid.add_theme_constant_override("v_separation", 10)
	box.add_child(grid)
	for t: String in ["", "Frames a second", "Average", "Slowest 1 %", "Longest", "Late"]:
		_line(grid, t, 20, Color("b9ad9b"))
	for r in results:
		_line(grid, NAMES[r.part], 24, Color("eadfcb"))
		_line(grid, "%.0f" % r.fps, 24, Color("9fb36a") if r.fps > Settings.num("frame_rate") * 0.97 else Color("d0523f"))
		for v: float in [r.average, r.slow, r.worst]:
			_line(grid, "%.1f ms" % v, 24, Color("eadfcb"))
		_line(grid, "%d of %d" % [r.late, r.frames], 24, Color("eadfcb"))
	_line(box, "Take a photo of this page. It is also kept in LocalState, reports, measure.txt.", 22, Color("eadfcb"))
	_line(box, "%s   Back" % Pad.label("back"), 22, Color("e0b465"))


func _line(to: Control, text: String, size: int, color: Color) -> void:
	var l := Label.new()
	l.text = text
	l.add_theme_font_size_override("font_size", size)
	l.add_theme_color_override("font_color", color)
	to.add_child(l)


func _on_menu(a: String, down: bool) -> void:
	if down and done and a in ["back", "accept", "pause"]:
		get_tree().paused = false
		Pad.mode = "play"
		get_tree().change_scene_to_file(ProjectSettings.get_setting("application/run/main_scene"))
