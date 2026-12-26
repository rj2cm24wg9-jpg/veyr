extends Node3D
## Pictures of our hero in the running game, from the game's own camera or from close by. Not part of the game.
##   godot --path native-godot --resolution 1280x720 res://tests/people/shots/hero_shots.tscn -- <absolute folder> <shots.json>
## A shot: {file, at: [x, z], face: [x, z], who, wear: [item ids], do: [button names to hold], act: swing|dodge|gather|hurt|fall,
## wait: seconds, first: true, cam: {yaw, dist, eye, look, fov}}. Without cam it is what the player sees; yaw is in degrees round
## the hero, 0 from behind. What a shot leaves out stays as the one before it had it.

var _main: Main
var _cam := Camera3D.new()


func _ready() -> void:
	Main.saving = false
	var args := OS.get_cmdline_user_args()
	Settings.file = "user://shots_%d.json" % OS.get_process_id()
	Settings.read()
	_main = (load("res://scenes/main.tscn") as PackedScene).instantiate()
	add_child(_main)
	add_child(_cam)
	var p: VillageHero = _main.player
	p.controls = false
	RenderingServer.render_loop_enabled = false
	for i in 3:
		await get_tree().process_frame
	if not _main.world.wilds.is_settled:
		await _main.world.wilds.settled
	for s: Dictionary in JSON.parse_string(FileAccess.get_file_as_string(args[1])):
		await _shoot(p, s, args[0])
	get_tree().quit()


func _shoot(p: VillageHero, s: Dictionary, folder: String) -> void:
	if s.has("who"):
		p.figure.be({"who": s["who"]})
	if s.has("wear"):
		JourneyAid.empty()
		for id: String in s["wear"]:
			JourneyAid.give(id, 1)
			JourneyAid.wear(id)
	if s.has("at"):
		p.set_down(Vector3(s["at"][0], 0, s["at"][1]), p.yaw)
	if s.has("face"):
		p.face(Vector3(s["face"][0], 0, s["face"][1]))
	p.set_first_person(s.get("first", false))
	while not p.figure.ready_to_show():
		await get_tree().process_frame
	for a: String in s.get("do", []):
		Pad.send(a, true)
		if InputMap.has_action(a):
			Input.action_press(a)
	p.controls = not (s.get("do", []) as Array).is_empty()
	await _pass(float(s.get("run", 0.4)))
	match s.get("act", ""):
		"swing":
			p.controls = true
			Input.action_press("attack")
			await _pass(0.03)
			Input.action_release("attack")
		"dodge": p.dodge()
		"gather": p.reach_down()
		"hurt": p.take_hit(3, p.global_position + p.forward() * 2.0)
		"fall": p.take_hit(roundi(p.max_hp) + 50, p.global_position + p.forward() * 2.0)
	await _pass(float(s.get("wait", 0.0)))
	if s.has("cam"):
		var c: Dictionary = s["cam"]
		var turn := p.yaw + PI + deg_to_rad(float(c.get("yaw", 0.0)))
		var far := float(c.get("dist", 3.0))
		_cam.fov = float(c.get("fov", 40.0))
		_cam.global_position = p.global_position + Vector3(sin(turn) * far, float(c.get("eye", 1.5)), cos(turn) * far)
		_cam.look_at(p.global_position + Vector3.UP * float(c.get("look", 1.0)))
		_cam.current = true
	else:
		p.camera.current = true
	RenderingServer.render_loop_enabled = true
	get_tree().paused = true
	for i in 3:
		await get_tree().process_frame
	await RenderingServer.frame_post_draw
	get_viewport().get_texture().get_image().save_png(folder.path_join(str(s["file"]) + ".png"))
	get_tree().paused = false
	RenderingServer.render_loop_enabled = false
	for a: String in s.get("do", []):
		Pad.send(a, false)
		if InputMap.has_action(a):
			Input.action_release(a)
	p.controls = false
	if p.hp <= 0.0:
		p.revive()
	print("shot ", s["file"])


func _pass(seconds: float) -> void:
	for i in ceili(seconds * 60.0):
		await get_tree().physics_frame
