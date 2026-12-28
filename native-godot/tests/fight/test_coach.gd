extends Suite
## The first-fight coach: five lessons, each once, never two close together, silent past level 3, kept in the save.


func test_each_lesson_once_and_never_two_close_together() -> void:
	var p := Progress.new()
	var lines: Dictionary = GameData.table("combat").coach.COACH_LINES
	same(p.note_coach("tell", 0.0), lines.tell, "the red ground is named first")
	same(p.note_coach("hurt", 1.0), "", "but not another lesson inside the gap")
	same(p.note_coach("hurt", 7.0), lines.hurt, "after the gap it is said")
	same(p.note_coach("hurt", 20.0), "", "and never again")
	same(p.note_coach("nonsense", 30.0), "", "an unknown moment says nothing")
	p.xp = 99999
	same(p.note_coach("kill", 40.0), "", "a veteran is not lectured")


func test_the_lessons_are_kept_and_old_saves_load() -> void:
	var p := Progress.new()
	p.note_coach("hit", 0.0)
	var q := Progress.new()
	q.from_data(p.to_data())
	same(q.coach, ["hit"] as Array[String], "kept in the save")
	q.from_data({"xp": 10})
	same(q.coach, [] as Array[String], "an old save without them loads")
	q.from_data({"coach": ["hit", "nonsense", 3]})
	same(q.coach, ["hit"] as Array[String], "and a damaged list keeps only real lessons")


func test_the_game_feeds_the_coach() -> void:
	var m := await start()
	m._coach_clock = 100.0
	m.player.hurt.emit(5, "hit")
	same(m.hud._line.text, GameData.table("combat").coach.COACH_LINES.hurt, "taking a blow is named on the HUD")
	m.hud.say("Your hands are knocked from them.", 6.0)
	m._coach_clock += 10.0
	m.player.dodged.emit()
	same(m.hud._line.text, "Your hands are knocked from them.", "a lesson never talks over the game")
	same(m.player.progress.coach, ["hurt"] as Array[String], "and is not spent while it waits")
	m.hud.hush()
	m.player.dodged.emit()
	same(m.player.progress.coach, ["hurt", "dodged"] as Array[String], "a clean roll is noted")
	await stop(m)
