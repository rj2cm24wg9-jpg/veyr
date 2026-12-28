extends Node
## Pictures of a fight in Hearthfen, as a television shows it: the star closing, whole, the open foe, the answer, the pay, Cookie.
##   godot --path native-godot res://tests/fight/shots/fight_shots.tscn -- /absolute/folder [cookie]

var _folder := ""


func _ready() -> void:
	Main.saving = false
	Settings.file = "user://fight_shots_%d.json" % OS.get_process_id()
	Settings.put("show_speed", false)
	_folder = OS.get_cmdline_user_args()[0]
	var m := (load("res://scenes/main.tscn") as PackedScene).instantiate() as Main
	add_child(m)
	await get_tree().create_timer(0.5).timeout
	m.hud.hush(true)
	var p := m.player
	var r: FightReads = m.systems.fight_reads
	# far enough and off to the side that the foe is not hidden behind the hero in the pictures
	var f := m._spawn("goblin", p.global_position + p.forward() * 2.6 + Vector3(1.2, 0, 0))
	p.face(f.global_position - p.global_position)
	if OS.get_cmdline_user_args().has("cookie"):
		f.take_hit(999, p.global_position)
		await _cookie(m, r)
		get_tree().quit()
		return
	await _till(func() -> bool: return r.stars().size() and r.stars()[0].closed > 0.4)
	await _take("1_star_closing")
	await _till(func() -> bool: return r.stars().size() and r.stars()[0].closed >= 1.0)
	await _take("2_star_whole")
	_trigger(1.0)
	await _till(func() -> bool:
		p.block_time = 0.05
		return r._parried > 0.0)
	await _take("3_strike_now")
	_trigger(0.0)
	p._answer = 0.5
	p.strike()
	await _take("4_riposte")
	f.take_hit(999, p.global_position)
	await _till(func() -> bool: return r.line().get("title", "") == "Spoils")
	await _take("5_spoils")
	get_tree().quit()


func _cookie(m: Main, r: FightReads) -> void:
	var p := m.player
	p.global_position = m.world.ring + Vector3(0.6, 0.1, 4.0)
	p.face(m.boss.global_position - p.global_position)
	await _till(func() -> bool: return r.stars().size() and r.stars()[0].closed >= 1.0)
	await _take("6_cookie_star")
	await _till(func() -> bool: return p.hp < p.progress.max_hp())
	for i in 4:
		await get_tree().physics_frame
	await _take("7_struck")


func _trigger(value: float) -> void:
	var e := InputEventJoypadMotion.new()
	e.axis = JOY_AXIS_TRIGGER_LEFT
	e.axis_value = value
	Input.parse_input_event(e)


func _till(what: Callable) -> void:
	get_viewport().disable_3d = true # nobody looks meanwhile
	for i in 1500:
		if what.call():
			break
		await get_tree().physics_frame
	get_viewport().disable_3d = false


func _take(name_: String) -> void:
	get_tree().paused = true # the picture takes longer than the moment
	for i in 3:
		await get_tree().process_frame
	await RenderingServer.frame_post_draw
	get_viewport().get_texture().get_image().save_png(_folder.path_join(name_ + ".png"))
	get_tree().paused = false
