extends Node
## Pictures of falling, of helping and of the marker for a friend out of sight. Needs a screen (or xvfb); software drawing
## will do. The friend is told where to be, as their console would tell it:
##   godot --path native-godot --resolution 1920x1080 res://tests/net/shots/rescue_shots.tscn -- /absolute/folder [HUD size]

const BEA := 7
const HERE := Vector3(-2.5, 0.1, 17)

var _main: Main
var _bea: Friend
var _at := HERE
var _way := 0.0
var _hp := 100.0
var _flags := 0
var _hands := 0.0


func _ready() -> void:
	Main.saving = false
	Settings.file = "user://rescue_shots_%d.json" % OS.get_process_id() # never the player's own
	Settings.read()
	Settings.put("show_speed", false)
	var folder := OS.get_cmdline_user_args()[0]
	if OS.get_cmdline_user_args().size() > 1:
		Settings.put("hud_scale", int(OS.get_cmdline_user_args()[1]))
	_main = (load("res://scenes/main.tscn") as PackedScene).instantiate()
	add_child(_main)
	var p := _main.player
	p.bag.add("wpn_stone_knife")
	p.bag.equip(p.bag.stacks.size() - 1)
	# a world with a friend in it, and no network under it
	Net.set_process(false)
	Net.code = "K7X4P2"
	Net.state = Net.HOST
	Net.roster = {1: {"name": "Ash", "seat": 0}, BEA: {"name": "Bea", "seat": 1}}
	Net.entered.emit()
	Net.joined.emit(BEA)
	_bea = _main.coop.friends[BEA]
	_bea.wear(Friend.dress_of({"body": "f"}, p.bag))
	_main.hud.hush(true)
	await get_tree().create_timer(1.0).timeout
	var r := _main.coop.rescue
	# we lie there, and somebody is on the way
	_stand(p, HERE, Vector3(0.2, 0, -1))
	_at = HERE + Vector3(3, 0, -8)
	_way = PI
	p.take_hit(100000, HERE + Vector3.FORWARD)
	await _take(folder, "1_down", 90)
	_at = HERE + Vector3(1.1, 0, -0.9)
	_way = 2.3
	# in the middle of a fight
	_main.boss.set_physics_process(false)
	_main.boss.state = SliceFoe.RECOVER
	await _take(folder, "2_reached", 30)
	r.asked(BEA, "start", 1, 0.0)
	_flags = Friend.HANDS
	_hands = 2.0
	await _take(folder, "3_pulled_up", 40)
	r.rule.now += 3.0
	r.asked(BEA, "finish", 1, 0.0)
	_flags = 0
	_hands = 0.0
	_main.boss.state = SliceFoe.IDLE
	await _take(folder, "4_up", 20)
	# they lie there
	_main.hud.hush(true)
	p.hp = 100.0
	_hp = 0.0
	_at = HERE + Vector3(0.6, 0, -1.6)
	r.asked(BEA, "down", 0, 0.0)
	await _take(folder, "5_offer", 90)
	p.controls = true
	Pad.send("interact", true)
	await _take(folder, "6_helping", 40)
	Pad.send("interact", false)
	await _take(folder, "7_let_go", 20)
	_main.hud.hush(true)
	_at = HERE + Vector3(-9, 0, 7)
	await _take(folder, "8_out_of_sight", 40)
	_hp = 100.0
	await _take(folder, "9_out_of_sight_and_well", 40)
	get_tree().quit()


func _process(_dt: float) -> void:
	if _bea:
		_bea.hear(PackedFloat32Array([_at.x, _at.y, _at.z, _way, _hp, 100.0, _flags, _hands]))


func _stand(p: Player, at: Vector3, way: Vector3) -> void:
	p.global_position = at
	p.velocity = Vector3.ZERO
	p.face(way)


func _take(folder: String, name_: String, settle: int) -> void:
	# a software card takes a second for each of these: only the last few are drawn whole
	get_viewport().disable_3d = true
	for i in settle:
		await get_tree().process_frame
	get_viewport().disable_3d = false
	for i in 4:
		await get_tree().process_frame
	await RenderingServer.frame_post_draw
	get_viewport().get_texture().get_image().save_png(folder.path_join(name_ + ".png"))
	print(name_)
