extends Node
## Pictures of each thing that can be gathered where it lies in the real game, from the player's own camera and close by:
##   godot --path native-godot res://tests/models/shots/model_shots.tscn -- /absolute/folder [preset]


func _ready() -> void:
	Main.saving = false
	var args := OS.get_cmdline_user_args()
	Settings.file = "user://model_shots_%d.json" % OS.get_process_id()
	Settings.read()
	if args.size() > 1:
		Settings.put("preset", args[1])
	var m := (load("res://scenes/main.tscn") as PackedScene).instantiate() as Main
	add_child(m)
	var p: VillageHero = m.player
	p.controls = false
	var eye := Camera3D.new()
	eye.fov = 45
	add_child(eye)
	for item: String in ["mat_wood", "mat_flint", "mat_fibre"]:
		var n: GatherNode = m.world.nodes.filter(func(g: GatherNode) -> bool: return g.item == item)[0]
		p.set_down((n.global_position + Vector3(0.4, 0, 2.4)) * Vector3(1, 0, 1), PI)
		p.camera.make_current()
		await _take(args[0], item + "_played")
		eye.global_position = n.global_position + Vector3(1.6, 1.3, 1.9)
		eye.look_at(n.global_position + Vector3(0, 0.3, 0))
		eye.make_current()
		await _take(args[0], item + "_close")
	DirAccess.remove_absolute(Settings.file)
	get_tree().quit()


func _take(folder: String, name_: String) -> void:
	for i in 20:
		await get_tree().process_frame
	await RenderingServer.frame_post_draw
	get_viewport().get_texture().get_image().save_png(folder.path_join(name_ + ".png"))
