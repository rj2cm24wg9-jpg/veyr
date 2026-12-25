extends Control

# No camera, light, terrain, saves, network or world preload on this screen.
const Display = preload("res://display_state.gd")
const GOLD := Color("efbd77")
const IVORY := Color("f7ead4")
var profile := 0
var row := 0
var details := false
var entering := false
var error := ""
var gpu := ""
var pad_axis := 0
var updates: JavaScriptObject
var update_status := "Local build"
var can_update := false
var version := str(ProjectSettings.get_setting("application/config/version"))
var shell := "Standalone"

func _ready():
	apply_profile(0)
	gpu = RenderingServer.get_video_adapter_name()
	if OS.has_feature("web"):
		updates = JavaScriptBridge.get_interface("VeyrContent")
		if updates:
			shell = updates.shell
			updates.enter()
			read_status()
		var name_js = JavaScriptBridge.eval("""(() => {
			const gl = document.querySelector('canvas')?.getContext('webgl2');
			const ext = gl?.getExtension('WEBGL_debug_renderer_info');
			return ext ? gl.getParameter(ext.UNMASKED_RENDERER_WEBGL) : '';
		})()""",true)
		if name_js:
			gpu = str(name_js)
	Input.joy_connection_changed.connect(_connection)
	queue_redraw()

func read_status():
	update_status = updates.status()
	can_update = updates.available()
	queue_redraw()
	if update_status == "Checking for updates":
		get_tree().create_timer(0.5).timeout.connect(read_status,CONNECT_ONE_SHOT)

func _exit_tree():
	if updates:
		updates.leave()

func _connection(_device: int, _connected: bool):
	pad_axis = 0
	queue_redraw()

func apply_profile(index: int):
	profile = posmod(index, 3)
	Display.apply(get_viewport(),profile)
	queue_redraw()

func renderer_hint() -> String:
	for key in ["swiftshader","llvmpipe","warp","software","basic render","softpipe"]:
		if gpu.to_lower().contains(key):
			return "Software renderer detected"
	for key in ["nvidia","radeon","apple gpu","intel(r)","adreno","mali","amd ","geforce"]:
		if gpu.to_lower().contains(key):
			return "GPU reported by browser or driver"
	return "Renderer unverified"

func _input(event: InputEvent):
	if entering:
		return
	if event is InputEventJoypadMotion and event.axis in [JOY_AXIS_LEFT_X,JOY_AXIS_LEFT_Y]:
		if absf(event.axis_value) < 0.3:
			if event.axis + 1 == pad_axis:
				pad_axis = 0
		elif absf(event.axis_value) > 0.65 and pad_axis == 0:
			pad_axis = event.axis + 1
			if not details:
				if event.axis == JOY_AXIS_LEFT_Y:
					row = posmod(row + int(signf(event.axis_value)),3)
				elif row == 1:
					apply_profile(profile + int(signf(event.axis_value)))
				queue_redraw()
		return
	if not event.is_pressed() or event.is_echo():
		return
	var key: int = event.keycode if event is InputEventKey else 0
	var button := int(event.button_index) if event is InputEventJoypadButton else -1
	var confirm := key == KEY_ENTER or button == JOY_BUTTON_A
	var back := key == KEY_ESCAPE or button == JOY_BUTTON_B
	if details:
		if updates and (button == JOY_BUTTON_X or key == KEY_U):
			if can_update:
				updates.apply()
			elif update_status != "Checking for updates":
				updates.enter()
				read_status()
			get_viewport().set_input_as_handled()
			return
		if confirm:
			apply_profile(0)
			row = 0
		if back or confirm:
			details = false
	elif button == JOY_BUTTON_START or key == KEY_F1:
		details = true
	elif key == KEY_UP or button == JOY_BUTTON_DPAD_UP:
		row = posmod(row-1,3)
	elif key == KEY_DOWN or button == JOY_BUTTON_DPAD_DOWN:
		row = (row+1)%3
	elif row == 1 and (key == KEY_LEFT or button == JOY_BUTTON_DPAD_LEFT):
		apply_profile(profile-1)
	elif row == 1 and (confirm or key == KEY_RIGHT or button == JOY_BUTTON_DPAD_RIGHT):
		apply_profile(profile+1)
	elif confirm and row == 2:
		details = true
	elif confirm and row == 0:
		entering = true
		open_world.call_deferred()
	elif back:
		row = 0
	else:
		return
	get_viewport().set_input_as_handled()
	queue_redraw()

func open_world():
	# Let the loading message paint. The initiating A cannot reach Tanic.
	await get_tree().process_frame
	await get_tree().process_frame
	var status := get_tree().change_scene_to_file("res://hearthfen.tscn")
	if status != OK:
		error = "Load failed (%d). Return to retry." % status
		entering = false
		details = true
		queue_redraw()

func line_at(text: String, y: float, height: int, ink: Color = IVORY):
	draw_string(ThemeDB.fallback_font,Vector2(0,y),text,HORIZONTAL_ALIGNMENT_CENTER,size.x,height,ink)

func _draw():
	var selection: String = ["Enter the quarry","Graphics","Diagnostics"][row]
	Display.announce("Entering quarry" if entering else "%s • %s • %s • Hearthfen %s • %s • %s" % [
		"Diagnostics" if details else "Hearthfen", renderer_hint() if details else selection,Display.PROFILES[profile],version,shell,update_status])
	draw_rect(Rect2(Vector2.ZERO,size),Color("191724"))
	draw_set_transform(Vector2(0,(size.y-720)*0.5))
	line_at("V E Y R M A R C H    /    T H E   S E C O N D   B E L L",106,18,GOLD)
	line_at("Hearthfen" if not details else "Diagnostics & recovery",200,54)
	line_at("Hearthfen %s    •    Godot %s    •    Shell %s" % [
		version, Engine.get_version_info().string.split("-")[0], shell],240,17,GOLD)
	if entering:
		line_at("Entering the quarry…",370,28)
		return
	if details:
		line_at(renderer_hint(),285,26,GOLD)
		line_at(gpu.left(94) if gpu else "No adapter information",330,18)
		line_at("%s    •    %s    •    %d controllers" % [OS.get_name(),RenderingServer.get_current_rendering_method(),Input.get_connected_joypads().size()],380,21)
		line_at("%s    •    %d%% 3D scale    •    %d FPS cap" % [Display.PROFILES[profile],roundi(Display.SCALES[profile]*100),Engine.max_fps],425,22)
		line_at("Storage: local persistence available" if OS.is_userfs_persistent() else "Storage: session only",466,18,GOLD)
		line_at(error if error else "Recovery changes graphics only. Your save stays intact.",510,20)
		line_at(update_status,557,20,GOLD)
		var action := "       X  Apply update" if can_update else ("       X  Check again" if updates else "")
		line_at("A  Restore Low       B  Back" + action,616,23,GOLD)
		return
	var labels := ["Enter the quarry","Graphics     ‹  %s  ›" % Display.PROFILES[profile],"Diagnostics & recovery"]
	for i in 3:
		var rect := Rect2(size.x/2-235,266+i*76,470,62)
		draw_rect(rect,Color("403344") if i == row else Color("252231"))
		if i == row:
			draw_rect(rect,GOLD,false,2)
		line_at(labels[i],307+i*76,25,GOLD if i == row else IVORY)
	line_at(update_status + "   /   Menu to review" if can_update else "Safe Startup   /   Low on every launch",552,19)
	line_at("D-pad  Navigate      A  Select      Menu  Diagnostics",624,21,GOLD)
