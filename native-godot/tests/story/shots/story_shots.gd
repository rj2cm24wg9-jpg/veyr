extends Node
## Pictures of Hearthfen's people, their quests and the places these lead to, for a person to look at. Needs a screen (or
## xvfb); software drawing will do. Several can run at once, each with a part of the names:
##   godot --path native-godot res://tests/story/shots/story_shots.tscn -- /absolute/folder [name name ...]

var _folder := ""
var _only: PackedStringArray


func _ready() -> void:
	Main.saving = false
	Settings.file = "user://story_shots_settings_%d.json" % OS.get_process_id() # never the player's own
	Settings.put("show_speed", false)
	_folder = OS.get_cmdline_user_args()[0]
	_only = OS.get_cmdline_user_args().slice(1)
	var m := (load("res://scenes/main.tscn") as PackedScene).instantiate() as Main
	add_child(m)
	var p: VillageHero = m.player
	JourneyAid.past_tanic()
	JourneyAid.learn(200)
	await get_tree().create_timer(0.5).timeout
	m.hud.hush(true)
	var penn: Vector3 = m.story.people.penn.global_position
	await _take("penn_offer", m, penn + Vector3(1.6, 0, 1.8), Vector3(-0.8, 0, -1), func() -> void: m._near().act.call())
	await _take("taken", m, penn + Vector3(1.6, 0, 1.8), Vector3(-0.8, 0, -1), func() -> void:
		QuestBook.take_up(p.progress, "q_penn")
		m._lines.clear()
		m.hud.hush()
		m.story._take_up("q_mara"))
	await _take("square", m, GameData.from_web(1, -9), Vector3(0, 0, -1))
	await _take("fibre", m, GameData.from_web(-6.5, 28.6), Vector3(0.1, 0, -1), func() -> void: m.story.follow("q_penn"))
	await _take("give", m, penn + Vector3(1.6, 0, 1.8), Vector3(-0.8, 0, -1), func() -> void: JourneyAid.give("mat_fibre", 4))
	await _take("paid", m, penn + Vector3(1.6, 0, 1.8), Vector3(-0.8, 0, -1), func() -> void:
		m.story._after("q_penn", QuestBook.pass_step(p.progress, p.bag, "q_penn", Vector2.ZERO, "penn")))
	await _take("journal", m, penn + Vector3(1.6, 0, 1.8), Vector3(-0.8, 0, -1), func() -> void:
		m.hud.hush(true)
		m.show_screen("journal"))
	await _take("board", m, m.world.board + Vector3(-1.2, 0, 2.4), Vector3(0.6, 0, -1), func() -> void: m.show_screen("board"))
	m.show_screen("")
	QuestBook.take_up(p.progress, "q_first_hearth")
	await _take("hearth", m, GameData.from_web(-31.5, 55), Vector3(0.35, 0, -1))
	await _take("bridge", m, GameData.from_web(71, -5), Vector3(-1, 0, -0.45))
	await _take("shrine", m, GameData.from_web(27, 111), Vector3(-1, 0, -0.35), Callable(), 40)
	var quests: Dictionary = Game.sheet.quests.duplicate(true)
	quests.q_first_hearth.done = true
	JourneyAid.remember("quests", quests)
	QuestBook.take_up(p.progress, "q_stilt_camp")
	await _take("camp", m, GameData.from_web(-41, 87), Vector3(0.05, 0, -1), Callable(), 40)
	get_tree().quit()


func _take(name_: String, m: Main, at: Vector3, way: Vector3, then := Callable(), settle := 6) -> void:
	if then.is_valid() and _only and not name_ in _only:
		m.set_down(at * Vector3(1, 0, 1), 0.0)
		await get_tree().process_frame
		then.call()
	if _only and not name_ in _only:
		return
	m.set_down(at * Vector3(1, 0, 1), 0.0)
	m.player.face(way)
	for i in settle:
		await get_tree().process_frame
	if then.is_valid():
		then.call()
		for i in 4:
			await get_tree().process_frame
	await RenderingServer.frame_post_draw
	get_viewport().get_texture().get_image().save_png(_folder.path_join(name_ + ".png"))
	print(name_, "  draw calls ", RenderingServer.get_rendering_info(RenderingServer.RENDERING_INFO_TOTAL_DRAW_CALLS_IN_FRAME))
