extends Node
## Pictures of the Lanternvein, its seams, the tub, the boards and the scales, for a person to look at. Needs a screen (or
## xvfb); software drawing will do. Also prints what each costs to draw:
##   godot --path native-godot res://tests/mine/shots/mine_shots.tscn -- /absolute/folder [name name ...]

var _folder := ""
var _only: PackedStringArray
var _mine: Node3D
var _hero: Player


func _ready() -> void:
	Main.saving = false
	Settings.file = "user://mine_shots_settings_%d.json" % OS.get_process_id() # never the player's own
	Settings.put("show_speed", false)
	_folder = OS.get_cmdline_user_args()[0]
	_only = OS.get_cmdline_user_args().slice(1)
	var m := (load("res://scenes/main.tscn") as PackedScene).instantiate() as Main
	add_child(m)
	_mine = m.systems.lanternvein
	_hero = m.player
	_hero.bag.add("wpn_stone_knife")
	_hero.progress.finish_first_loop()
	_hero.progress.crowns = 40
	for i in _hero.bag.stacks.size():
		if GameData.item(_hero.bag.stacks[i].def).get("family", "") == "pick":
			_hero.bag.equip(i)
	await get_tree().create_timer(0.5).timeout
	m.hud.hush(true)
	_mine._raise(true)
	var out := Vector3(sin(_mine.DOOR_TURN + PI), 0, cos(_mine.DOOR_TURN + PI)) * -1.0
	await _take("adit", m, _mine.door() + out * 7.0, -out)
	await _take("adit_near", m, _mine.door() + out * 2.6, -out)
	await _down("mouth", m, 0.0, 3.2, 1.0)
	await _down("tub", m, MineShape.rail_x(6.8), 6.8, 1.0)
	await _down("board", m, MineShape.rail_x(9.0) - 0.6, 3.6, 1.0)
	var s: OreSeam = _mine.seams.filter(func(o: OreSeam) -> bool: return o.ore == "copper")[0]
	await _down("seam", m, s.position.x * 0.45 + MineShape.rail_x(s.position.z) * 0.55, s.position.z - 1.6, 1.0, func() -> void:
		_mine.tub.come(s.position.z)
		_mine.tub.z = _mine.tub.goal
		_mine.tub.loads.assign(["copper", "copper", "stone"])
		_mine.tub._place()
		_mine.tub._show())
	_mine.owed = {"copper": 2, "stone": 1}
	await _down("riding", m, MineShape.rail_x(_mine.tub.z) + 1.0, _mine.tub.z, -1.0, func() -> void: _mine.ride.board(), 3)
	_mine.ride.drop()
	_mine.tub.from_data({"z": 6.0, "loads": ["copper", "copper", "stone"], "heaps": [["copper", "copper", "stone"], ["iron"]]})
	await _down("weigh", m, MineShape.rail_x(6.0) - 1.2, 6.6, 1.0)
	await _down("weighed", m, MineShape.rail_x(6.0) - 1.2, 4.2, 1.0, func() -> void: _mine.weigh(), 10)
	await _down("heap", m, MineShape.rail_x(16.4), 16.4, 1.0)
	await _down("hall", m, 4.0, 40.0, 1.0)
	await _down("lode", m, -4.0, 58.5, 1.0)
	await _down("lake", m, 5.4, 65.8, 0.0)
	await _down("deeps", m, 3.0, 74.0, 1.0)
	get_tree().quit()


## `way` is along the mine: 1 down it, -1 up, 0 to the lake.
func _down(name_: String, m: Main, x: float, z: float, way: float, then := Callable(), settle := 12) -> void:
	await _take(name_, m, _mine.to_global(Vector3(x, MineShape.floor_at(x, z), z)), _mine.global_basis * (Vector3(0, 0, way) if way else Vector3(1, 0, 0)), then, settle)


func _take(name_: String, m: Main, at: Vector3, way: Vector3, then := Callable(), settle := 12) -> void:
	if _only and not name_ in _only:
		if then.is_valid():
			then.call()
		return
	_hero.global_position = at + Vector3(0, 0.1, 0)
	_hero.velocity = Vector3.ZERO
	_hero.face(way)
	_hero.yaw.rotation.y = atan2(-way.x, -way.z)
	for i in 14:
		await get_tree().physics_frame
	if then.is_valid():
		then.call()
	for i in settle:
		await get_tree().process_frame
	await RenderingServer.frame_post_draw
	get_viewport().get_texture().get_image().save_png("%s/%s.png" % [_folder, name_])
	print("%s: %d draw calls, %d triangles" % [name_, RenderingServer.get_rendering_info(RenderingServer.RENDERING_INFO_TOTAL_DRAW_CALLS_IN_FRAME),
		RenderingServer.get_rendering_info(RenderingServer.RENDERING_INFO_TOTAL_PRIMITIVES_IN_FRAME)])
