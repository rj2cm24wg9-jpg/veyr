extends Node3D
## Pictures of the people on an empty stage, for looking closely at faces, armour and moves. Not part of the game.
##   godot --path native-godot --resolution 900x1200 res://tests/people/shots/stage.tscn -- <absolute folder> <shots.json>
## A shot: {file, who, code, main, off, move: [ahead, aside], seconds, act, act_seconds, at, guard, ride, yaw, dist, eye, look,
## fov, light}: yaw in degrees round the person (0 from the front), eye and look the heights of camera and target.

var _sun: DirectionalLight3D
var _env: Environment
var _cam: Camera3D


func _ready() -> void:
	var args := OS.get_cmdline_user_args()
	var shots: Array = JSON.parse_string(FileAccess.get_file_as_string(args[1]))
	_build()
	var people: Dictionary[String, Person] = {}
	for s: Dictionary in shots:
		var name_ := str(s.get("who", "hallam"))
		if not people.has(name_):
			var made := Person.new()
			add_child(made)
			made.be(StringName(name_))
			people[name_] = made
		for k: String in people:
			people[k].visible = k == name_
		await _shoot(people[name_], s, args[0])
	get_tree().quit()


func _build() -> void:
	Perf.process_mode = Node.PROCESS_MODE_DISABLED
	Perf.visible = false
	get_tree().root.scaling_3d_scale = 1.0
	get_tree().root.msaa_3d = Viewport.MSAA_4X
	_sun = DirectionalLight3D.new()
	_sun.shadow_enabled = true
	_sun.directional_shadow_max_distance = 12.0
	add_child(_sun)
	_env = Environment.new()
	_env.background_mode = Environment.BG_COLOR
	_env.background_color = Color(0.36, 0.34, 0.36)
	_env.ambient_light_source = Environment.AMBIENT_SOURCE_COLOR
	_env.tonemap_mode = Environment.TONE_MAPPER_AGX
	var w := WorldEnvironment.new()
	w.environment = _env
	add_child(w)
	var floor_ := MeshInstance3D.new()
	var plane := PlaneMesh.new()
	plane.size = Vector2(30, 30)
	floor_.mesh = plane
	var m := StandardMaterial3D.new()
	m.albedo_color = Color(0.3, 0.28, 0.26)
	floor_.material_override = m
	add_child(floor_)
	_cam = Camera3D.new()
	add_child(_cam)


func _light(kind: String) -> void:
	match kind:
		"night":
			_sun.light_color = Color(0.6, 0.65, 0.9)
			_sun.light_energy = 0.35
			_env.ambient_light_color = Color(0.4, 0.42, 0.6)
			_env.ambient_light_energy = 0.35
		"dusk":
			_sun.light_color = Color(1.0, 0.72, 0.46)
			_sun.light_energy = 1.5
			_env.ambient_light_color = Color(0.62, 0.56, 0.72)
			_env.ambient_light_energy = 0.6
		_:
			_sun.light_color = Color(1.0, 0.93, 0.84)
			_sun.light_energy = 1.6
			_env.ambient_light_color = Color(0.75, 0.76, 0.85)
			_env.ambient_light_energy = 0.7


func _shoot(p: Person, s: Dictionary, folder: String) -> void:
	_light(str(s.get("light", "day")))
	p.stop()
	p.wear(str(s.get("code", PersonCut.BARE)))
	p.wait_dressed()
	p.hold(str(s.get("main", "")), str(s.get("off", "")))
	var go: Array = s.get("move", [0, 0])
	p.move(float(go[0]), float(go[1]))
	p.guard(bool(s.get("guard", false)))
	p.ride(bool(s.get("ride", false)))
	var yaw := deg_to_rad(float(s.get("yaw", 0)))
	_sun.rotation = Vector3(-0.8, yaw + deg_to_rad(float(s.get("sun", 40))), 0)
	var target := Vector3(0, float(s.get("look", 0.95)), 0)
	_cam.fov = float(s.get("fov", 30))
	_cam.position = Vector3(sin(yaw), 0, cos(yaw)) * float(s.get("dist", 4.4)) + Vector3.UP * float(s.get("eye", 1.2))
	_cam.look_at(target)
	# the clock is ours, so that a picture is the same on every machine
	Engine.time_scale = 1.0
	await _pass(float(s.get("seconds", 1.0)))
	if s.has("act"):
		p.act(StringName(str(s.act)), float(s.get("act_seconds", 0.5)))
		await _pass(float(s.get("at", 0.2)))
	RenderingServer.render_loop_enabled = true
	await RenderingServer.frame_post_draw
	await RenderingServer.frame_post_draw
	get_viewport().get_texture().get_image().save_png(folder.path_join(str(s.file) + ".png"))
	print("shot ", s.file)


## Time goes on, but nothing is drawn: on a machine without a graphics card every picture takes a second.
func _pass(seconds: float) -> void:
	RenderingServer.render_loop_enabled = false
	var t := 0.0
	while t < seconds:
		await get_tree().process_frame
		t += get_process_delta_time()
