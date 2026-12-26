extends Node
## The way from Cookie to Bram as the player sees it, through the hero's own camera and with the HUD:
## godot --path native-godot res://tests/bosses/shots/loop_shots.tscn -- /absolute/folder

var m: Main
var p: VillageHero
var folder := ""

func _ready() -> void:
	Main.saving = false
	Settings.file = "user://shots_%d.json" % OS.get_process_id()
	Settings.read()
	folder = OS.get_cmdline_user_args()[0]
	m = (load("res://scenes/main.tscn") as PackedScene).instantiate() as Main
	add_child(m)
	p = m.player
	JourneyAid.past_tanic()
	p.progress.live("knocks")
	for stage: String in ["read", "talked", "ember"]:
		p.progress.mark(stage)
	await _frames(5)
	if not m.world.wilds.is_settled:
		await m.world.wilds.settled
	await _stand(m.lair("cookie"), 16.0)
	m._objective()
	await _take("1_road_to_cookie", 30)
	await _fight("2_cookie", 6.0, func() -> bool: return m.boss.state == SliceFoe.TELL)
	p.hp = 100.0
	m.boss.take_hit(999999, p.global_position)
	await _take("3_cookie_falls", 25)
	await _stand(m.lair("bram"), 22.0)
	m._objective()
	await _take("4_road_to_bram", 30)
	await _fight("5_bram_first", 5.0, func() -> bool: return (m.boss as Bram).now in [Bram.WIND, Bram.CHARGE_TELL])
	m.boss.take_hit(int(m.boss.hp - m.boss.max_hp * 0.48), p.global_position)
	await _fight("6_bram_second", 5.0, func() -> bool: return m.boss.phase == 2 and (m.boss as Bram).now in [Bram.WIND, Bram.CHARGE_TELL, Bram.LEAP_TELL, Bram.LEAP])
	m.boss.take_hit(int(m.boss.hp - m.boss.max_hp * 0.18), p.global_position)
	await _fight("7_bram_third", 5.0, func() -> bool: return m.boss.phase == 3 and (m.boss as Bram).now in [Bram.WIND, Bram.CHARGE_TELL, Bram.LEAP_TELL, Bram.LEAP])
	p.hp = 100.0
	m.boss.take_hit(999999, p.global_position)
	await _take("8_bram_falls", 25)
	# a guest past Cookie, in the world of a host who is not
	JourneyAid._reach(func(r: Realm) -> void: r.world.flags.erase(GameData.bosses.bram.flag))
	p.progress._show()
	m.coop.visiting = true
	await _stand(m.world.tanic, 6.0)
	m._objective()
	m._point()
	await _take("9_guest_further_along", 200)
	print("flags ", p.progress.flags, " maul ", p.bag.count_of("wpn_bram_maul"))
	get_tree().quit()


func _stand(at: Vector3, far: float) -> void:
	m.set_down(at + GameData.from_web(0.35, -1.0).normalized() * far + Vector3(0, 1.0, 0), p.yaw)
	p.face((at - p.global_position) * Vector3(1, 0, 1))
	await _frames(40)


## Goes to him and waits for the moment, looking at him.
func _fight(what: String, far: float, moment: Callable) -> void:
	m.set_down(m.boss.global_position + GameData.from_web(0.35, -1.0).normalized() * far + Vector3(0, 0.5, 0), p.yaw)
	for i in 900:
		p.hp = 100.0
		p.face((m.boss.global_position - p.global_position) * Vector3(1, 0, 1))
		if moment.call():
			break
		await get_tree().physics_frame
	print(what, " came: ", moment.call(), " phase ", m.boss.phase)
	await _take(what, 3)


func _frames(n: int) -> void:
	for i in n:
		await get_tree().process_frame


func _take(what: String, wait: int) -> void:
	await _frames(wait)
	await RenderingServer.frame_post_draw
	get_viewport().get_texture().get_image().save_png(folder.path_join(what + ".png"))
	print(what, " card ", m._next(), " mark ", m.hud._mark.at)
