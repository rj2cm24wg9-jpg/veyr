extends Node
## Pictures of the land from fixed places, for a person to compare one version with another. Needs a screen (or xvfb):
##   godot --path native-godot res://tests/look/shots/look_shots.tscn -- /absolute/folder [preset] [view,view...] [hour] [sky] [bolt]
## It also prints what each view asks of the graphics card. Those are counts, the same on any machine; the time is not.

## name: eye and what it looks at, on the browser game's map, metres above the ground there
const VIEWS := {
	"spawn": [1.5, 1.9, -26.0, 0.0, 2.2, 0.0], "market": [-2.5, 1.9, -10.5, 6.0, 1.3, -3.0], "forge": [4.2, 1.9, 4.6, 11.5, 1.6, 8.0],
	"bell": [3.5, 1.9, -3.5, -5.5, 1.9, 2.5], "north": [0.6, 1.9, 9.0, 7.0, 2.4, 24.0], "west": [-5.0, 1.9, -2.5, -20.0, 2.0, 4.0],
	"gate": [2.5, 1.9, 41.0, 0.5, 3.5, 0.0], "wood": [1.5, 1.8, 44.0, 14.0, 2.0, 62.0], "deep": [-48.0, 1.8, 30.0, -66.0, 1.6, 44.0],
	"ring": [5.0, 3.0, 45.0, 5.0, 1.0, 62.0], "hill": [24.0, 2.2, -5.0, 46.0, 2.5, 0.0], "wilds": [20.0, 2.0, 124.0, 12.0, 2.0, 150.0],
	"cut": [31.5, 3.4, -0.6, 44.0, 2.6, 0.6], "back": [-46.0, 7.0, 140.0, 0.0, 2.0, 0.0], "above": [0.0, 60.0, 0.1, 0.0, 0.0, 0.0],
}


func _ready() -> void:
	Main.saving = false
	var args := OS.get_cmdline_user_args()
	Settings.file = "user://look_shots_%d.json" % OS.get_process_id()
	Settings.read()
	if args.size() > 1:
		Settings.put("preset", args[1])
	var m := (load("res://scenes/main.tscn") as PackedScene).instantiate() as Main
	add_child(m)
	Game.hour = float(args[3]) if args.size() > 3 else 18.6
	Game.day = 0
	m.systems.weather.turn(args[4] if args.size() > 4 else "clear")
	m.player.controls = false
	m.player.visible = false
	m.hud.visible = false
	var eye := Camera3D.new()
	eye.fov = 62.0
	eye.far = 1200.0
	add_child(eye)
	var ground := func(x: float, z: float) -> float:
		return m.world.wilds.shape.height(x, z) if maxf(absf(x), absf(z)) > WildsShape.INNER else 0.0
	for view: String in VIEWS:
		if args.size() > 2 and not args[2].split(",").has(view):
			continue
		var v: Array = VIEWS[view]
		var at := GameData.from_web(v[0], v[2])
		var to := GameData.from_web(v[3], v[5])
		at.y = v[1] + ground.call(at.x, at.z)
		to.y = v[4] + ground.call(to.x, to.z)
		eye.projection = Camera3D.PROJECTION_ORTHOGONAL if view == "above" else Camera3D.PROJECTION_PERSPECTIVE
		eye.size = 66.0
		eye.look_at_from_position(at, to, Vector3.UP if view != "above" else Vector3.BACK)
		eye.make_current()
		m.player.global_position = Vector3(at.x, at.y - v[1] + 0.1, at.z) # the land is drawn round the player
		m.player.velocity = Vector3.ZERO
		if view == "cut": # a trench into the hill, to see its earth, stone and ore
			for i in 9:
				m.world.site.dig_at(GameData.from_web(34.0 + i, 0.4) + Vector3(0, 2.4, 0), 1.7, 9)
				await get_tree().physics_frame
			while m.world.site.busy():
				await get_tree().physics_frame
		RenderingServer.render_loop_enabled = false # nobody looks until everything is in its place
		for i in 14:
			await get_tree().process_frame
			Perf.set_picture(1.0)
		if not m.world.wilds.is_settled:
			await m.world.wilds.settled
		RenderingServer.render_loop_enabled = true
		for i in 6:
			await get_tree().process_frame
			Perf.set_picture(1.0)
		if args.size() > 3:
			Game.hour = float(args[3])
		if args.has("bolt"):
			m.systems.weather.strike()
			# held at its brightest: a picture here takes longer to draw than the whole stroke
			m.systems.weather.set_process(false)
			m.systems.weather._bolt.visible = true
			PaintedDusk.flash = 1.0
			RenderingServer.global_shader_parameter_set(&"sky_bolt", Vector4(m.systems.weather._toward.x, 0.62, m.systems.weather._toward.z, 1.6))
			await get_tree().process_frame
		await RenderingServer.frame_post_draw
		get_viewport().get_texture().get_image().save_png(args[0].path_join(view + ".png"))
		var seen: Array[int] = []
		for pass_: RenderingServer.ViewportRenderInfoType in [RenderingServer.VIEWPORT_RENDER_INFO_TYPE_VISIBLE, RenderingServer.VIEWPORT_RENDER_INFO_TYPE_SHADOW]:
			for what: RenderingServer.ViewportRenderInfo in [RenderingServer.VIEWPORT_RENDER_INFO_DRAW_CALLS_IN_FRAME, RenderingServer.VIEWPORT_RENDER_INFO_PRIMITIVES_IN_FRAME]:
				seen.append(RenderingServer.viewport_get_render_info(get_viewport().get_viewport_rid(), pass_, what))
		print("%s, %s: seen %d draw calls %d triangles, shadows %d draw calls %d triangles, together %d and %d, graphics memory %d MB" % ([view, Settings.preset_name()] + seen + [seen[0] + seen[2], seen[1] + seen[3], RenderingServer.get_rendering_info(RenderingServer.RENDERING_INFO_VIDEO_MEM_USED) / 1048576]))
	DirAccess.remove_absolute(Settings.file)
	get_tree().quit()
