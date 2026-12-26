extends Suite
## What the quests put on the screen never stands between the player and the world. The step card is read, then it steps
## back; the design page gives the numbers (4.2): twelve seconds, then 55 in the hundred. Anything new in it, or closing a
## screen, has it back in full. What tells that a quest is done stands in the middle for some seconds, over the hero's head.
##   godot --headless --fixed-fps 60 --path native-godot res://tests/one_suite.tscn -- tests/ui/test_quest_panels.gd

const READ := 12.0
const RESTS := 0.55


## A television, not the square that a machine without a screen gives.
func start() -> Main:
	get_window().size = Vector2i(1920, 1080)
	return await super()


func card(m: Main) -> StepCard:
	return m.hud.find_children("*", "StepCard", true, false)[0]


## How strongly it is drawn, plate and words, with everything they stand in.
func ink(m: Main) -> Array[float]:
	var out: Array[float] = []
	for c: CanvasItem in [card(m), card(m).find_children("*", "Label", true, false)[-1]]:
		var a := c.self_modulate.a
		var n: Node = c
		while n is CanvasItem:
			a *= (n as CanvasItem).modulate.a if (n as CanvasItem).visible else 0.0
			n = n.get_parent()
		out.append(snappedf(a, 0.01))
	return out


func seconds(s: float) -> void:
	await frames(int(s * 60.0))


func until(what: Callable, most: float) -> bool:
	for i in int(most * 60.0):
		if what.call():
			return true
		await get_tree().physics_frame
	return false


## In full ink now and for as long as it takes to read, and stepped back right after.
func is_read(m: Main, when: String) -> void:
	await seconds(0.5)
	same(ink(m), [1.0, 1.0], when + ": in full")
	await seconds(READ - 1.0)
	same(ink(m), [1.0, 1.0], when + ": still, just before twelve seconds")
	await seconds(1.0)
	same(ink(m), [RESTS, RESTS], when + ": stepped back after them")


func test_it_is_read_and_steps_back() -> void:
	var m := await start()
	await is_read(m, "at the start")
	check(card(m).find_children("*", "Label", true, false).any(func(l: Label) -> bool: return l.text == m._next().title), "and still says what to do")
	check(not card(m).is_processing(), "and costs nothing until something is new")
	await seconds(20.0)
	same(ink(m), [RESTS, RESTS], "and it stays so")
	m.player.progress.changed.emit()
	m.player.bag.changed.emit()
	await seconds(0.5)
	same(ink(m), [RESTS, RESTS], "also when it is told the same again")
	await stop(m)


func test_anything_new_in_it_brings_it_back() -> void:
	var m := await start()
	await seconds(READ + 1.0)
	m.player.progress.mark("talked")
	await is_read(m, "another step")
	JourneyAid.give("mat_flint", 1)
	await is_read(m, "one more of what is wanted")
	await stop(m)


func test_closing_a_screen_brings_it_back() -> void:
	var m := await start()
	await seconds(READ + 1.0)
	m.show_screen("bag")
	await seconds(1.0)
	m.show_screen("")
	await is_read(m, "after the backpack")
	await stop(m)


## The picture at the start stands before the whole HUD for up to eight seconds; the first step is read after it.
func test_its_time_waits_for_the_first_picture_to_lift() -> void:
	var m := await start()
	var curtain := Curtain.before("Hearthfen", m.player.camera, func() -> bool: return false)
	m.add_child(curtain)
	await curtain.lifted
	await is_read(m, "after the picture")
	await stop(m)


## With large letters a long speech needs its place for a while. What came meanwhile is still read.
func test_its_time_waits_while_somebody_speaks() -> void:
	var m := await start()
	Settings.put("hud_scale", 140)
	Settings.put("safe_area", 10)
	m.player.progress.mark("talked")
	m.hud.say("You're awake. Good. ".repeat(18), 8.0, "Tanic")
	await seconds(1.0)
	same(ink(m), [0.0, 0.0], "it makes room")
	check(await until(func() -> bool: return ink(m)[0] > 0.0, 10.0), "and comes back when the speech is over")
	await is_read(m, "after the speech")
	Settings.put("hud_scale", 100)
	Settings.put("safe_area", 5)
	await stop(m)


## Every card there is, at every size of letters and every edge: beside the picture's middle, never over it.
func test_it_leaves_the_picture_free() -> void:
	var m := await start()
	var p: VillageHero = m.player
	var cards: Array[Dictionary] = [m._next()]
	p.progress.mark("talked")
	cards.append(m._next())
	for id: String in ["mat_flint", "mat_flint", "mat_wood", "wpn_stone_knife"]:
		JourneyAid.give(id, 1)
		cards.append(m._next())
	JourneyAid.past_tanic()
	cards.append(m._next())
	for id in QuestBook.HERE:
		for s in QuestBook.def(id).steps.size():
			p.progress.quests[id] = {"s": s, "b": 0, "done": false}
			cards.append(QuestBook.card(p.progress, p.bag, id))
	for text: int in [80, 100, 140]:
		for edge: int in [0, 5, 10]:
			Settings.put("hud_scale", text)
			Settings.put("safe_area", edge)
			for c in cards:
				m.hud.step(c)
				await frames(3)
				var view := get_viewport().get_visible_rect()
				var safe := view.grow_individual(-view.size.x * edge / 100.0, -view.size.y * edge / 100.0, -view.size.x * edge / 100.0, -view.size.y * edge / 100.0).grow(1.0)
				var at := card(m).get_global_rect()
				var what := "%s, letters %d, edge %d" % [c.title, text, edge]
				check(safe.encloses(at), what + ": inside the television's edge")
				check(at.end.x < view.size.x / 3.0, what + ": beside the middle, ends at %.2f" % (at.end.x / view.size.x))
				check(at.get_area() < view.get_area() * (0.07 if text <= 100 else 0.11), what + ": %.3f of the picture" % (at.get_area() / view.get_area()))
	Settings.put("hud_scale", 100)
	Settings.put("safe_area", 5)
	await stop(m)


## Everything the box in the middle can say, at every size of letters and every edge. The web game has each on one line, on a
## ground of 0.74; with large letters a line may break, but never so often that the box comes down over the hero.
func test_what_a_quest_paid_stays_over_the_heros_head() -> void:
	var m := await start()
	var p: VillageHero = m.player
	p.progress.mark("talked")
	var told := [["First notice done", FirstLoop.data().PAY, "Level 2 reached. Next: Take a pick to the copper hill"]]
	for id in QuestBook.HERE:
		var pay := QuestBook.pay_words(id)
		var quest: String = QuestBook.def(id).name
		told.append([quest, "Pays " + pay, "Journal: follow another quest, or the road"])
		told.append([quest + " done", "Earned " + pay, "Level 3 reached. You can carry no more of these yet. The rest is kept for you."])
	for text: int in [80, 100, 140]:
		for edge: int in [0, 5, 10]:
			Settings.put("hud_scale", text)
			Settings.put("safe_area", edge)
			for t: Array in told:
				m.hud.finished(t[0], t[1], t[2])
				await frames(3)
				var box: PanelContainer = m.hud._banner
				var at := box.get_global_rect()
				var height := get_viewport().get_visible_rect().size.y
				var head := p.camera.unproject_position(p.global_position + Vector3.UP * 1.85).y
				var what := "%s, letters %d, edge %d" % [t[0], text, edge]
				check(box.is_visible_in_tree() and at.end.y < head, what + ": ends at %.2f, the head is at %.2f" % [at.end.y / height, head / height])
				check(not at.intersects(card(m).get_global_rect()), what + ": beside the step card")
				var lines := box.find_children("*", "Label", true, false).map(func(l: Label) -> int: return l.get_line_count())
				check(lines[1] == 1 and (lines[0] == 1 or text > 100), what + ": name and pay on a line each: %s" % [lines])
	near(m.hud._banner.get_theme_stylebox("panel").bg_color.a, 0.74, 0.01, "and the world shows through as on the web")
	Settings.put("hud_scale", 100)
	Settings.put("safe_area", 5)
	await stop(m)
