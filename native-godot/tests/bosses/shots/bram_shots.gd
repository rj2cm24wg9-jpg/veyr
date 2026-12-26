extends Node
## Pictures of Bram in his grove, in the running game: godot --path native-godot res://tests/bosses/shots/bram_shots.tscn -- /absolute/folder

func _ready() -> void:
	Main.saving = false
	Settings.file = "user://shots_%d.json" % OS.get_process_id()
	Settings.read()
	var folder := OS.get_cmdline_user_args()[0]
	var m := (load("res://scenes/main.tscn") as PackedScene).instantiate() as Main
	add_child(m)
	var p: VillageHero = m.player
	p.progress.live("knocks")
	JourneyAid.past_tanic()
	Game.at_once("felled", {"boss": "cookie"})
	m._call_foes()
	p.controls = false
	var eye := Camera3D.new()
	eye.fov = 55.0
	add_child(eye)
	var b := m.boss as Bram
	var stand := b.global_position + GameData.from_web(-4.0, -12.0)
	m.set_down(stand + Vector3(0, 1.0, 0), m.player.yaw)
	p.face(b.global_position - stand)
	await get_tree().process_frame
	if not m.world.wilds.is_settled:
		await m.world.wilds.settled
	await _take(folder, "1_asleep", 20)
	for shot: Array in [["2_wakes", Bram.INTRO, 5.0, 1, 0.95, 0], ["3_blow", Bram.WIND, 3.6, 1, 0.75, 0], ["4_lands", Bram.SWING, 3.6, 1, 0.9, 0], ["5_charge", Bram.CHARGE_TELL, 7.0, 1, 0.8, 0],
			["6_leap", Bram.LEAP, 6.0, 2, 0.5, 0], ["7_overhead", Bram.WIND, 4.0, 3, 0.9, 2], ["8_reels", Bram.STAGGER, 3.4, 3, 0.5, 0]]:
		p.hp = 100.0
		b.global_position = b.centre + GameData.from_web(-1.0, 3.6)
		m.set_down(b.global_position + (GameData.from_web(-0.9, 0.35)).normalized() * float(shot[2]) + Vector3(0, 0.1, 0), m.player.yaw)
		p.face(b.global_position - p.global_position)
		b._look = (p.global_position - b.global_position).normalized() * Vector3(1, 0, 1)
		b._aim_at = p.global_position
		b._from = b.global_position
		b.phase = shot[3]
		b._go(shot[1], b._long(shot[1]) if shot[1] != Bram.STAGGER else 1.4)
		b._blow = shot[5]
		b.set_physics_process(false)
		b._turn_body()
		b._clock = b._dur * float(shot[4])
		if shot[1] == Bram.LEAP:
			b.global_position = b._from.lerp(b._aim_at, 0.4) + Vector3(0, 2.6, 0)
		b._marks()
		_look(eye, b, p)
		for i in 60:
			b._process(1.0 / 60.0)
		await _take(folder, shot[0], 8)
	b.set_physics_process(true)
	b.phase = 2
	b.global_position = b.centre + GameData.from_web(-1.0, 3.6)
	b.roots(p.global_position)
	b.fall()
	for i in 120:
		b._process(1.0 / 60.0)
	_look(eye, b, p)
	await _take(folder, "9_kneels", 30)
	print(Perf.line())
	get_tree().quit()


## From beside the hero, both in the picture.
func _look(eye: Camera3D, b: Bram, p: VillageHero) -> void:
	var way := (b.global_position - p.global_position) * Vector3(1, 0, 1)
	var aside := way.normalized().cross(Vector3.UP)
	eye.global_position = p.global_position - way.normalized() * 2.2 + aside * 2.4 + Vector3(0, 2.0, 0)
	eye.look_at(b.global_position + Vector3(0, 1.1, 0))
	eye.current = true


func _take(folder: String, what: String, wait: int) -> void:
	for i in wait:
		await get_tree().process_frame
	await RenderingServer.frame_post_draw
	get_viewport().get_texture().get_image().save_png(folder.path_join(what + ".png"))
	print(what, " draws ", RenderingServer.get_rendering_info(RenderingServer.RENDERING_INFO_TOTAL_DRAW_CALLS_IN_FRAME), " triangles ", RenderingServer.get_rendering_info(RenderingServer.RENDERING_INFO_TOTAL_PRIMITIVES_IN_FRAME))
