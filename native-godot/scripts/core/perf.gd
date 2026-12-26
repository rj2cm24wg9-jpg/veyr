extends CanvasLayer
## Autoload. Measures what a frame really costs, keeps the picture's scale where the frame rate holds, and writes a line
## a minute to the log, with what the longest frames of it were late with. Numbers count as frame rates only from the
## machine they were measured on: the line names it.

const WINDOW := 600 ## frames looked at
const LOG_SECONDS := 60.0
const STEP := 0.1
const GPU_ROOM := 0.90 ## the graphics card may use this much of a frame before the picture gets smaller
const GPU_SPARE := 0.62 ## under this it gets larger again
const DOWN_AFTER := 1.0
const UP_AFTER := 8.0
## Godot's Compatibility renderer on OpenGL ES (an Xbox One) has no clock on the graphics card. There the frames themselves say it.
const LATE_FRAME := 1.15 ## of a frame's time; more than this for a while is a picture too large
const STEADY_FRAME := 1.05
const TRY_LARGER_AFTER := 60.0 ## doubled each time the larger picture turned out too much

var scale_now := 1.0
var late := LateFrames.new()

var _times := PackedFloat32Array()
var _at := 0
var _count := 0
var _last := 0
var _gpu := 0.0
var _cpu := 0.0
var _scripts := 0.0
var _physics := 0.0
var _drawn := DisplayServer.get_name() != "headless"
var _told := false ## the graphics card has said how long it needs
var _high := 0.0
var _low := 0.0
var _frame := 0.0 ## a frame's usual length, for a card without a clock
var _try_after := TRY_LARGER_AFTER
var _tried := false ## the last step was one up
var _compatibility := RenderingServer.get_current_rendering_method() == "gl_compatibility"
var _since_log := 0.0
var _since_draw := 0.0
var _label := Label.new()


func _ready() -> void:
	process_mode = Node.PROCESS_MODE_ALWAYS
	layer = 100
	_times.resize(WINDOW)
	RenderingServer.viewport_set_measure_render_time(get_tree().root.get_viewport_rid(), true)
	# the top right corner is the one the HUD leaves free
	_label.set_anchors_preset(Control.PRESET_TOP_RIGHT)
	_label.grow_horizontal = Control.GROW_DIRECTION_BEGIN
	_label.horizontal_alignment = HORIZONTAL_ALIGNMENT_RIGHT
	_label.add_theme_font_size_override("font_size", HudLayout.TEXT)
	_label.add_theme_constant_override("outline_size", 6)
	_label.add_theme_color_override("font_outline_color", Color(0, 0, 0, 0.8))
	add_child(_label)
	Settings.changed.connect(func(id: String) -> void:
		if id == "preset":
			set_picture(Settings.preset().high)
		if id in ["safe_area", "hud_scale"]:
			_place())
	get_viewport().size_changed.connect(_place)
	if _drawn: # without a picture no frame is late
		late.listen(get_tree())
	_place()
	set_picture(Settings.preset().high)


func _process(_dt: float) -> void:
	var now := Time.get_ticks_usec()
	var ms := (now - _last) / 1000.0 if _last else 0.0
	_last = now
	var view := get_tree().root.get_viewport_rid()
	var card := RenderingServer.viewport_get_measured_render_time_gpu(view)
	if card > 0.0 and not _told: # without this line in a console's log the picture cannot follow what the card can do
		_told = true
		print("The graphics card says how long it needs: %.1f ms for one of its first pictures." % card)
	if ms <= 0.0 or ms > 2000.0: # the first frame, or back from being put aside
		return
	_times[_at] = ms
	_at = (_at + 1) % WINDOW
	_count = mini(_count + 1, WINDOW)
	_gpu = lerpf(_gpu, card, 0.1)
	_cpu = lerpf(_cpu, RenderingServer.viewport_get_measured_render_time_cpu(view) + RenderingServer.get_frame_setup_time_cpu(), 0.1)
	_scripts = lerpf(_scripts, late.scripts if _drawn else Performance.get_monitor(Performance.TIME_PROCESS) * 1000.0, 0.1)
	_physics = lerpf(_physics, late.physics if _drawn else Performance.get_monitor(Performance.TIME_PHYSICS_PROCESS) * 1000.0, 0.1)
	if _drawn and _compatibility and card <= 0.0:
		_hold_by_frames(ms)
	else:
		_hold(ms / 1000.0)
	_since_log += ms / 1000.0
	if _since_log > LOG_SECONDS:
		_since_log = 0.0
		print("\n".join(PackedStringArray([line()]) + late.take()))
	_since_draw += ms / 1000.0
	# a menu has the screen to itself
	visible = Settings.value("show_speed") and not Pad.menu
	if visible and _since_draw > 0.5:
		_since_draw = 0.0
		_label.text = short()


## The game is put aside or left, and there may be no next minute.
func _notification(what: int) -> void:
	if what in [NOTIFICATION_APPLICATION_PAUSED, NOTIFICATION_WM_CLOSE_REQUEST, NOTIFICATION_EXIT_TREE]:
		var last := late.take()
		if last:
			print("\n".join(last))


## Moves the scale in steps, seldom: every change makes the renderer's buffers anew, which is a hitch of its own.
func _hold(dt: float) -> void:
	if _gpu <= 0.0:
		return
	var p := Settings.preset()
	var budget := 1000.0 / float(p.fps)
	_high = _high + dt if _gpu > budget * GPU_ROOM else 0.0
	# the next step up costs about the square of the scale more
	var up := pow(minf(scale_now + STEP, 1.0) / scale_now, 2.0)
	_low = _low + dt if _gpu * up < budget * GPU_SPARE + 0.01 else 0.0
	if _high > DOWN_AFTER and scale_now > float(p.low) + 0.001:
		set_picture(maxf(scale_now - STEP, p.low))
	elif _low > UP_AFTER and scale_now < float(p.high) - 0.001:
		set_picture(minf(scale_now + STEP, p.high))


## The same without the card's own time. A frame that waits for the screen never looks short, so a larger picture is only ever a try.
func _hold_by_frames(ms: float) -> void:
	var p := Settings.preset()
	var budget := 1000.0 / float(p.fps)
	ms = minf(ms, budget * 4.0) # one long hitch is not a picture too large
	_frame = lerpf(_frame, ms, 0.1)
	var dt := ms / 1000.0
	# a smaller picture does not help scripts and physics that are late themselves
	_high = _high + dt if _frame > budget * LATE_FRAME and _scripts + _physics < budget * 0.6 else 0.0
	_low = _low + dt if _frame < budget * STEADY_FRAME else 0.0
	if _high > DOWN_AFTER and scale_now > float(p.low) + 0.001:
		if _tried:
			_try_after *= 2.0
		_tried = false
		set_picture(maxf(scale_now - STEP, p.low))
	elif _low > _try_after and scale_now < float(p.high) - 0.001:
		_tried = true
		set_picture(minf(scale_now + STEP, p.high))


func set_picture(to: float) -> void:
	_high = 0.0
	_low = 0.0
	scale_now = to
	var view := get_tree().root
	# the Compatibility renderer has no FSR and warns when asked for it
	view.scaling_3d_mode = Viewport.SCALING_3D_MODE_BILINEAR if to >= 0.999 or _compatibility else Viewport.SCALING_3D_MODE_FSR
	view.scaling_3d_scale = to


## The last ten seconds: middle frame, the slowest one in a hundred, and the slowest.
func numbers() -> Dictionary:
	var t := _times.slice(0, _count)
	t.sort()
	if t.is_empty():
		return {}
	var limit := 1000.0 / float(Settings.preset().fps) * LateFrames.LATE
	var missed := 0
	for v in t:
		if v > limit:
			missed += 1
	return {"middle": t[t.size() / 2], "slow": t[int(t.size() * 0.99)], "worst": t[t.size() - 1], "missed": missed, "frames": t.size()}


## For the corner of a television: a few words a line, so it never reaches the boss bar.
func short() -> String:
	var n := numbers()
	if n.is_empty():
		return ""
	return "%.0f fps   %.1f ms\nslowest 1%% %.1f ms\n%d of %d late\ngraphics %.1f ms\nscripts %.1f ms\n%d draws\npicture %d%%" % [
		1000.0 / n.middle, n.middle, n.slow, n.missed, n.frames, _gpu, _scripts + _physics,
		Performance.get_monitor(Performance.RENDER_TOTAL_DRAW_CALLS_IN_FRAME), roundi(scale_now * 100.0)]


func _place() -> void:
	var edge: Vector2 = HudLayout.measure(get_viewport().get_visible_rect().size, Settings.part("safe_area")).edge
	_label.offset_left = -edge.x
	_label.offset_right = -edge.x
	_label.offset_top = edge.y


func line() -> String:
	var n := numbers()
	if n.is_empty():
		return "No frames yet."
	return "%.0f fps, middle frame %.1f ms, slowest 1%% %.1f ms, worst %.1f ms, %d of %d late; graphics card %.1f ms, drawing on the processor %.1f ms, scripts %.1f ms, physics %.1f ms; %d draw calls, %.2f M triangles, picture %d%%; memory %d MB, graphics %d MB, %d nodes; %s, %s, %s" % [
		1000.0 / n.middle, n.middle, n.slow, n.worst, n.missed, n.frames, _gpu, _cpu, _scripts, _physics,
		Performance.get_monitor(Performance.RENDER_TOTAL_DRAW_CALLS_IN_FRAME), Performance.get_monitor(Performance.RENDER_TOTAL_PRIMITIVES_IN_FRAME) / 1.0e6, roundi(scale_now * 100.0),
		_memory(), int(Performance.get_monitor(Performance.RENDER_VIDEO_MEM_USED) / 1048576.0), Performance.get_monitor(Performance.OBJECT_NODE_COUNT),
		OS.get_model_name(), RenderingServer.get_video_adapter_name(), Settings.preset_name()]


## What the system counts for the whole game where it says so (a console), else what the engine counts.
func _memory() -> int:
	var m := OS.get_memory_info()
	if OS.has_feature("xbox") and int(m.physical) > 0:
		return (int(m.physical) - int(m.free)) >> 20
	return int(OS.get_static_memory_usage()) >> 20
