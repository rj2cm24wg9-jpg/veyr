extends Node
## Pictures of the first loop, step by step, for a person to look at. Needs a screen (or xvfb); software drawing will do:
##   godot --fixed-fps 60 --path native-godot res://tests/loop/shots/loop_shots.tscn -- /absolute/folder

var _folder := ""


func _ready() -> void:
	Main.saving = false
	Settings.file = "user://loop_shots_%d.json" % OS.get_process_id()
	Settings.put("show_speed", false)
	_folder = OS.get_cmdline_user_args()[0]
	var m := (load("res://scenes/main.tscn") as PackedScene).instantiate() as Main
	add_child(m)
	var p: VillageHero = m.player
	var w := m.world
	if not w.wilds.is_settled: # the game keeps its curtain down until then
		await w.wilds.settled
	await _take("1_wake", p, w.spawn, w.board - w.spawn, 20)
	await _take("2_board_near", p, w.board + Vector3(-1.0, 0, 2.0), Vector3(0.6, 0, -1))
	m._near().act.call()
	await _take("3_board_read", p, p.global_position, Vector3(0.6, 0, -1))
	m.show_screen("")
	await _take("4_tanic", p, w.tanic + Vector3(-1.8, 0, 1.1), Vector3(1, 0, -0.5))
	m._near().act.call()
	await _take("5_tanic_speaks", p, p.global_position, Vector3(1, 0, -0.5))
	while not m._lines.is_empty():
		m._next_line()
	var flint := w.nodes[0].global_position
	await _take("6_way_to_flint", p, GameData.from_web(1, 28), Vector3(0, 0, -1))
	await _take("7_flint", p, flint + Vector3(0.6, 0, 1.9), Vector3(-0.3, 0, -1))
	m._near().act.call()
	await _take("8_flint_taken", p, p.global_position, Vector3(-0.3, 0, -1), 40)
	JourneyAid.give("mat_flint", 1)
	var wood: Vector3 = w.nodes.filter(func(n: GatherNode) -> bool: return n.item == "mat_wood")[0].global_position
	await _take("9_wood", p, wood + Vector3(0.6, 0, 1.9), Vector3(-0.3, 0, -1))
	JourneyAid.give("mat_wood", 1)
	await _take("10_make", p, p.global_position, Vector3(-0.3, 0, -1))
	m.show_screen("craft")
	await _take("11_craft", p, p.global_position, Vector3(-0.3, 0, -1))
	m._on_crafted(FirstLoop.recipe())
	await _take("12_return", p, w.tanic + Vector3(-1.8, 0, 1.1), Vector3(1, 0, -0.5))
	m._near().act.call()
	while not m._lines.is_empty():
		m._next_line()
	await _take("13_paid", p, p.global_position, Vector3(1, 0, -0.5))
	var goblin := Foes.by_key("g1").global_position
	p.set_down((goblin + Vector3(0, 0, 9)) * Vector3(1, 0, 1), PI)
	for i in 3:
		await get_tree().physics_frame
	p.cast_ember()
	await _take("14_ember", p, p.global_position, Vector3.FORWARD, 12) # it leaves the hand after nine frames
	get_tree().quit()


func _take(name_: String, p: VillageHero, at: Vector3, way: Vector3, settle := 6) -> void:
	if at != p.global_position:
		p.set_down(at * Vector3(1, 0, 1), 0.0)
	p.face(way)
	RenderingServer.render_loop_enabled = false # only the last frames are drawn; needs --fixed-fps
	for i in settle:
		await get_tree().process_frame
	RenderingServer.render_loop_enabled = true
	for i in 3:
		await RenderingServer.frame_post_draw
	get_viewport().get_texture().get_image().save_png(_folder.path_join(name_ + ".png"))
	print(name_, "  draw calls ", RenderingServer.get_rendering_info(RenderingServer.RENDERING_INFO_TOTAL_DRAW_CALLS_IN_FRAME))
