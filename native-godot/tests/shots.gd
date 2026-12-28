extends Node
## Pictures of the real game for a person to look at. Needs a screen (or xvfb) and Vulkan or OpenGL, software will do:
##   godot --path native-godot res://tests/shots.tscn -- /absolute/folder [performance|balanced|quality]
## It also prints what each view asks of the graphics card. Those are counts, the same on any machine; the time is not.


func _ready() -> void:
	Main.saving = false
	var folder := OS.get_cmdline_user_args()[0]
	# never the player's own options
	Settings.file = "user://shots_%d.json" % OS.get_process_id()
	Settings.read()
	if OS.get_cmdline_user_args().size() > 1:
		Settings.put("preset", OS.get_cmdline_user_args()[1])
	var m := (load("res://scenes/main.tscn") as PackedScene).instantiate() as Main
	add_child(m)
	var p := m.player
	p.controls = false
	var hill := GameData.from_web(Hearthfen.DIG_AT.x, Hearthfen.DIG_AT.y)
	# the far trees come in over the first seconds: count when they are all there
	p.global_position = Vector3(-1.5, 0.1, 23)
	await get_tree().process_frame
	if not m.world.wilds.is_settled:
		await m.world.wilds.settled
	await _take(folder, "1_hearthfen", p, Vector3(-1.5, 0.1, 23), Vector3(3, 0, -14))
	p.swap()
	await _take(folder, "2_copper_hill", p, hill + Vector3(17.5, 0.1, 5), Vector3(-1, 0, -0.25))
	# a short tunnel, dug with a good pick
	for i in 18:
		for k in 3:
			m.world.site.dig_at(hill + Vector3(12.5 - i * 0.6, 1.3, 0), 1.45, 9)
	p.set_first_person(true)
	await _take(folder, "3_tunnel", p, hill + Vector3(7.5, 0.6, 0.0), Vector3(-1, -0.05, 0.1))
	p.set_first_person(false)
	p.swap()
	# out in the hills, once the land there is drawn
	for v: Array in [["6_wilds", Vector3(-9, 0, 9)], ["7_look_back", Vector3(4, 0, -9)]]:
		var at: Vector3 = m.world.lookout + v[1]
		at.y = m.world.wilds.shape.height(at.x, at.z) + 0.1
		p.global_position = at
		await get_tree().process_frame
		if not m.world.wilds.is_settled:
			await m.world.wilds.settled
		await _take(folder, v[0], p, at, (m.world.lookout - at) * Vector3(1, 0, 1))
	p.global_position = m.world.ring + Vector3(0.6, 0.1, 5.5)
	p.face(Vector3.FORWARD)
	while m.boss.state != SliceFoe.TELL:
		await get_tree().physics_frame
	await _take(folder, "4_cookie", p, p.global_position, Vector3.FORWARD, 6)
	m.show_screen("options")
	(m.hud._list.get_child(0) as SettingsPage).turn(1)
	Settings.put("show_speed", true)
	await _take(folder, "5_options", p, p.global_position, Vector3.FORWARD, 6)
	print(Perf.line())
	for which: String in ["pause", "bag", "earth"]:
		m.show_screen(which)
		await _take(folder, "8_" + which, p, p.global_position, Vector3.FORWARD, 3)
	m.show_screen("")
	# the largest text and the widest edge
	Settings.put("hud_scale", 140)
	Settings.put("safe_area", 10)
	m.hud.say("\n".join(GameData.story.wife), 60.0)
	await _take(folder, "9_large_text", p, p.global_position, Vector3.FORWARD, 6)
	print("draw calls ", RenderingServer.get_rendering_info(RenderingServer.RENDERING_INFO_TOTAL_DRAW_CALLS_IN_FRAME), ", triangles ", RenderingServer.get_rendering_info(RenderingServer.RENDERING_INFO_TOTAL_PRIMITIVES_IN_FRAME))
	get_tree().quit()


func _take(folder: String, name_: String, p: Player, at: Vector3, way: Vector3, settle := 24) -> void:
	p.global_position = at
	p.face(way)
	for i in settle:
		await get_tree().process_frame
	await RenderingServer.frame_post_draw
	get_viewport().get_texture().get_image().save_png(folder.path_join(name_ + ".png"))
	var seen: Array[int] = []
	var view := get_viewport().get_viewport_rid()
	for pass_: RenderingServer.ViewportRenderInfoType in [RenderingServer.VIEWPORT_RENDER_INFO_TYPE_VISIBLE, RenderingServer.VIEWPORT_RENDER_INFO_TYPE_SHADOW, RenderingServer.VIEWPORT_RENDER_INFO_TYPE_CANVAS]:
		for what: RenderingServer.ViewportRenderInfo in [RenderingServer.VIEWPORT_RENDER_INFO_DRAW_CALLS_IN_FRAME, RenderingServer.VIEWPORT_RENDER_INFO_PRIMITIVES_IN_FRAME]:
			seen.append(RenderingServer.viewport_get_render_info(view, pass_, what))
	print("%s, %s: seen %d draw calls %d triangles, shadows %d draw calls %d triangles, HUD %d draw calls, nodes %d" % ([name_, Settings.preset_name()] + seen.slice(0, 5) + [Performance.get_monitor(Performance.OBJECT_NODE_COUNT)]))
