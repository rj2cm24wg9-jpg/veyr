extends Node
## Pictures of building a home in the real game, worked with the controller alone as a player would:
## the ghost piece, placing, snapping a wall and roof, salvage, and what stands afterwards.
##   godot --path native-godot res://tests/build/shots/build_shots.tscn -- /absolute/folder
## Added by the visual-QC lane (infra/visual-qc); the building system itself is lane 3's
## (tests/build/test_building.gd is the logic proof this mirrors).

const PLOT := Vector2(16, -43) ## the middle of the homestead ground, in the web game's positions

var _folder := ""


func _ready() -> void:
	Main.saving = false
	Settings.file = "user://build_shots_%d.json" % OS.get_process_id()
	Settings.put("show_speed", false)
	_folder = OS.get_cmdline_user_args()[0]
	var m := (load("res://scenes/main.tscn") as PackedScene).instantiate() as Main
	add_child(m)
	await _frames(10)
	m.player.bag.from_data([])
	m.player.bag.add("mat_wood", 40, true)
	var at := GameData.from_web(PLOT.x, PLOT.y)
	at.y = m.systems["builder"].ground(at.x, at.z) + 0.1
	m.player.global_position = at
	m.player.velocity = Vector3.ZERO
	m.player.yaw.rotation.y = 0.0
	if not m.world.wilds.is_settled:
		await m.world.wilds.settled
	await _frames(10)
	# LB + Y opens building, with a floor ghost in hand
	_press(JOY_BUTTON_LEFT_SHOULDER, true)
	await _frames(2)
	await _tap(JOY_BUTTON_Y)
	_press(JOY_BUTTON_LEFT_SHOULDER, false)
	await _frames(6)
	await _take("1_ghost_floor")
	await _tap(JOY_BUTTON_A)
	await _frames(6)
	await _take("2_floor_placed")
	# RB to a wall, place it snapped to the floor
	await _tap(JOY_BUTTON_RIGHT_SHOULDER)
	await _frames(6)
	await _take("3_ghost_wall")
	await _tap(JOY_BUTTON_A)
	await _frames(6)
	# on to a roof the wall can carry
	for i in 40:
		if m.systems["builder"].kind == "roof":
			break
		await _tap(JOY_BUTTON_RIGHT_SHOULDER, 2)
	await _frames(6)
	await _take("4_ghost_roof")
	await _tap(JOY_BUTTON_A)
	await _frames(6)
	await _take("5_roof_placed")
	# X turns to salvage, pointed at the wall
	await _tap(JOY_BUTTON_X)
	if m.home.plot.pieces.size() > 1:
		m.systems["builder"].point_at(m.home.plot.pieces[1])
	await _frames(6)
	await _take("6_salvage")
	# B leaves; what stands, as the player sees it
	await _tap(JOY_BUTTON_B)
	await _frames(10)
	await _take("7_standing")
	print("pieces ", m.home.plot.pieces.map(func(p: Dictionary) -> String: return p.kind))
	get_tree().quit()


func _press(button: JoyButton, down: bool) -> void:
	var e := InputEventJoypadButton.new()
	e.button_index = button
	e.pressed = down
	e.pressure = 1.0 if down else 0.0
	Input.parse_input_event(e)


func _tap(button: JoyButton, wait := 3) -> void:
	_press(button, true)
	await _frames(wait)
	_press(button, false)
	await _frames(wait)


func _frames(n: int) -> void:
	for i in n:
		await get_tree().process_frame


func _take(name_: String) -> void:
	await RenderingServer.frame_post_draw
	get_viewport().get_texture().get_image().save_png(_folder.path_join(name_ + ".png"))
	print("shot ", name_)
