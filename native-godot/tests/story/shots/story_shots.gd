extends Node
## Pictures of Hearthfen's people, their quests and the places these lead to, for a person to look at. Needs a screen (or
## xvfb); software drawing will do. Several can run at once, each with a part of the names. --fixed-fps is needed:
##   godot --fixed-fps 60 --path native-godot res://tests/story/shots/story_shots.tscn -- /absolute/folder [name name ...]

var _folder := ""
var _only: PackedStringArray


func _ready() -> void:
	Main.saving = false
	Settings.file = "user://story_shots_settings_%d.json" % OS.get_process_id() # never the player's own
	Settings.put("show_speed", false)
	_folder = OS.get_cmdline_user_args()[0]
	_only = OS.get_cmdline_user_args().slice(1)
	RenderingServer.render_loop_enabled = false # software drawing is slow: only the last frames before a picture are drawn
	var m := (load("res://scenes/main.tscn") as PackedScene).instantiate() as Main
	add_child(m)
	var p: VillageHero = m.player
	JourneyAid.past_tanic()
	JourneyAid.learn(200)
	for v: Villager in m.story.people.values():
		v._wait = INF # everybody stays where they begin, but for those who are to be seen on their way
	await get_tree().create_timer(0.5).timeout
	m.hud.hush(true)
	var penn: Vector3 = m.story.people.penn.global_position
	await _take("penn_offer", m, penn + Vector3(1.4, 0, 1.6), Vector3(-0.8, 0, -1), func() -> void: m._near().act.call())
	await _take("taken", m, penn + Vector3(1.4, 0, 1.6), Vector3(-0.8, 0, -1), func() -> void:
		QuestBook.take_up(p.progress, "q_penn")
		m._lines.clear()
		m.hud.hush()
		m.story._take_up("q_mara"))
	await _take("square", m, GameData.from_web(1, -9), Vector3(0, 0, -1))
	await _take("fibre", m, GameData.from_web(-6.5, 28.6), Vector3(0.1, 0, -1), func() -> void: m.story.follow("q_penn"))
	await _take("give", m, penn + Vector3(1.4, 0, 1.6), Vector3(-0.8, 0, -1), func() -> void: JourneyAid.give("mat_fibre", 4))
	await _take("paid", m, penn + Vector3(1.4, 0, 1.6), Vector3(-0.8, 0, -1), func() -> void:
		m._near().act.call()
		m._next_line())
	await _take("journal", m, penn + Vector3(1.4, 0, 1.6), Vector3(-0.8, 0, -1), func() -> void:
		m.hud.hush(true)
		m.show_screen("journal"))
	await _take("board", m, m.world.board + Vector3(-1.2, 0, 2.4), Vector3(0.6, 0, -1), func() -> void: m.show_screen("board"))
	m.show_screen("")
	await _take("tanic", m, GameData.from_web(-3.5, 9.0), Vector3(0.9, 0, -0.55), _send.bind(m, "tanic", Vector2(-6.2, 9.5), 0.6))
	await _take("harl", m, GameData.from_web(-8, -5), Vector3(0.5, 0, -1), _send.bind(m, "v1", Vector2(-9.5, 0.0), 0.8))
	await _take("wren", m, GameData.from_web(-0.4, -2.5), Vector3(0.75, 0, -1), _send.bind(m, "child1", Vector2(-3.4, 0.3), 0.8))
	await _take("mabry", m, GameData.from_web(-8.2, 4.4), Vector3(-1, 0, -0.45))
	QuestBook.take_up(p.progress, "q_first_hearth")
	await _take("hearth", m, GameData.from_web(-31.5, 66), Vector3(0.55, 0, 1))
	await _take("read", m, GameData.from_web(-33.1, 63.5), Vector3(0.5, 0, 0.87), func() -> void: m._near().act.call())
	await _take("bridge", m, GameData.from_web(71, -5), Vector3(-1, 0, -0.45))
	await _take("shrine", m, GameData.from_web(27, 111), Vector3(-1, 0, -0.35), Callable(), 120)
	var quests: Dictionary = Game.sheet.quests.duplicate(true)
	quests.q_first_hearth.done = true
	JourneyAid.remember("quests", quests)
	QuestBook.take_up(p.progress, "q_stilt_camp")
	await _take("camp", m, GameData.from_web(-41, 87), Vector3(0.05, 0, -1), Callable(), 120)
	await _bell(m)
	get_tree().quit()


## The Second Bell, from the bell with no rope to the lid on his stool.
func _bell(m: Main) -> void:
	var q := m.second_bell
	m.story.follow("")
	JourneyAid.give("wpn_stone_pick")
	await _take("bell", m, GameData.from_web(-4.2, 7.2), Vector3(0.05, 0, 1), func() -> void: q._swing = 3.0)
	await _take("rope", m, GameData.from_web(-4.0, 5.4), Vector3(0.2, 0, 1))
	await _take("supper", m, GameData.from_web(-12.6, 1.8), Vector3(1, 0, 0.75))
	Game.note("sb", m.player.progress.beats + (["edge"] as Array[String]))
	await _take("copper", m, GameData.from_web(1.6, 43.6), Vector3(0.45, 0, -1))
	await _take("light", m, GameData.from_web(6, 36), Vector3(0.5, 0, -1))
	await _take("knock", m, GameData.from_web(2.4, 44.6), Vector3(0.55, 0, -1), func() -> void:
		q.struck(Vector2(0, 47.3))
		q._knocking = 1.6)
	q._knocking = -1.0
	await _take("digging", m, GameData.from_web(-9.8, 34.2), Vector3(1, 0, -0.25))
	Game.note("sb", m.player.progress.beats + (["lunch"] as Array[String]))
	await _take("ruts", m, GameData.from_web(-5.5, 41.4), Vector3(0.0, 0, 1), func() -> void: q._sought = 0.9)
	await _take("lid", m, GameData.from_web(-5.5, 38.9), Vector3(0.0, 0, 1), Callable(), 75)
	Game.note("sb", ["bell", "bowl", "edge", "knocks", "lunch", "lid", "home"])
	Game.at_once("felled", {"boss": "cookie"})
	q._held = 0.0
	await _take("stool", m, GameData.from_web(-12.0, 0.9), Vector3(1, 0, 0.7))
	await _take("hand", m, GameData.from_web(-13.2, -1.2), Vector3(1, 0, 0.05))


## Somebody on the way to their second stop, this many seconds after passing a place.
func _send(m: Main, id: String, web: Vector2, seconds: float) -> void:
	var v: Villager = m.story.people[id]
	v.global_position = GameData.from_web(web.x, web.y)
	v._set_out(1)
	for i in 30:
		v._physics_process(seconds / 30.0)
		v.body._clips.advance(seconds / 30.0)


func _take(name_: String, m: Main, at: Vector3, way: Vector3, then := Callable(), settle := 40) -> void:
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
	RenderingServer.render_loop_enabled = true
	for i in 34 if name_ == "knock" else 4: # its dust needs a moment
		await get_tree().process_frame
	await RenderingServer.frame_post_draw
	get_viewport().get_texture().get_image().save_png(_folder.path_join(name_ + ".png"))
	RenderingServer.render_loop_enabled = false
	print(name_, "  draw calls ", RenderingServer.get_rendering_info(RenderingServer.RENDERING_INFO_TOTAL_DRAW_CALLS_IN_FRAME))
