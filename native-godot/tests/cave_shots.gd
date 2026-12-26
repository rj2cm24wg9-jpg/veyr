extends "res://tests/caves/join_tests.gd"
## Pictures of the caves in the real game, for a person to look at. Needs a screen (or xvfb) and Vulkan, software will do:
##   godot --path native-godot res://tests/cave_shots.tscn -- /absolute/folder [performance|balanced|quality] [cave ids]
## It also prints what each view asks of the graphics card. Those are counts, the same on any machine.

var folder := ""
var _n := 0


func _ready() -> void:
	Main.saving = false
	# some a machine's screen wrapper puts in for a browser
	var args := Array(OS.get_cmdline_user_args()).filter(func(a: String) -> bool: return not a.begins_with("--"))
	folder = args[0]
	Settings.file = "user://cave_shots_%d.json" % OS.get_process_id() # never the player's own
	Settings.read()
	Settings.put("preset", args[1] if args.size() > 1 else "performance")
	begin()
	_set_seed(1)
	hero.controls = false
	hold("wpn_stone_pick")
	for l in land.of_land().rock().net.live:
		if args.size() < 3 or args.has(l.id):
			await _cave(l)
	get_tree().quit()


func _cave(l: CaveNet.Live) -> void:
	var name_ := l.id.trim_prefix("cave_")
	var m := l.mouth.frame()
	await take(name_ + "_1_mouth", m * Vector3(3.5, 0, -11), m * Vector3(0, 1.8, 0), false)
	if land.of_land().walls.has(l.id):
		await take(name_ + "_2_wall", m * Vector3(0.6, 0, -3.2), m * Vector3(0, 1.4, 1), true)
		land.of_land().break_wall(l.id)
	await take(name_ + "_3_door", m * Vector3(0, 0, -2.5), m * Vector3(0, 1.4, 6), true)
	var burrow := l.ways[0]
	await take(name_ + "_4_out", burrow[burrow.size() / 2], burrow[0] + Vector3(0, 1.6, 0), true)
	for i in l.rooms.size():
		var r := l.rooms[i]
		var from := r.at
		for w in l.ways.slice(0, l.own):
			if w[-1].distance_to(r.at) < 1.0:
				from = w[maxi(0, w.size() - 3)]
		await take("%s_5_room%d_%s" % [name_, i, r.role], from.lerp(r.at, 0.25), r.at + Vector3(0, 1.2, 0), i % 2 == 0)
	for f in l.finds:
		var to: Vector3 = l.room_at(f.at).at - f.at
		await take("%s_6_%s" % [name_, f.kind], f.at + to.normalized() * 2.6, f.at + Vector3(0, 0.6, 0), true)


func take(what: String, at: Vector3, toward: Vector3, first: bool) -> void:
	RenderingServer.render_loop_enabled = false
	if site.is_below(at):
		at.y += 0.3
	else:
		at = on_grass(at.x, at.z)
	var waited := await stand(at, 500)
	hero.set_first_person(first)
	look_along(toward - (hero.global_position + Vector3.UP * 1.6))
	RenderingServer.render_loop_enabled = true
	for i in 4:
		await get_tree().process_frame
	await RenderingServer.frame_post_draw
	_n += 1
	get_viewport().get_texture().get_image().save_png(folder.path_join(what + ".png"))
	var view := get_viewport().get_viewport_rid()
	var seen: Array[int] = []
	for pass_: RenderingServer.ViewportRenderInfoType in [RenderingServer.VIEWPORT_RENDER_INFO_TYPE_VISIBLE, RenderingServer.VIEWPORT_RENDER_INFO_TYPE_SHADOW]:
		for info: RenderingServer.ViewportRenderInfo in [RenderingServer.VIEWPORT_RENDER_INFO_DRAW_CALLS_IN_FRAME, RenderingServer.VIEWPORT_RENDER_INFO_PRIMITIVES_IN_FRAME]:
			seen.append(RenderingServer.viewport_get_render_info(view, pass_, info))
	print("%s, %s: seen %d draw calls %d triangles, shadows %d draw calls %d triangles; waited %d" % ([what, Settings.preset_name()] + seen + [waited]))
