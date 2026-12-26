extends Suite
## With large letters and a wide edge the parts of the HUD come close: none may lie over the words of another.
##   godot --headless --fixed-fps 60 --path native-godot res://tests/one_suite.tscn -- tests/hud/test_hud_apart.gd

const SIZES: Array[int] = [80, 100, 120, 140]
const EDGES: Array[int] = [0, 5, 10]


## A television, not the square that a machine without a screen gives.
func start() -> Main:
	get_window().size = Vector2i(1920, 1080)
	return await super()


func each_size(what: Callable) -> void:
	for text in SIZES:
		for edge in EDGES:
			Settings.put("hud_scale", text)
			Settings.put("safe_area", edge)
			await what.call("letters %d, edge %d" % [text, edge])
	Settings.put("hud_scale", 100)
	Settings.put("safe_area", 5)


## The plates that are to be seen in `box`, on the canvas.
func plates(box: Control) -> Array[Rect2]:
	var out: Array[Rect2] = []
	for c: Control in box.get_children():
		if c.is_visible_in_tree() and c.modulate.a > 0.0:
			out.append(c.get_global_rect())
	return out


func meets(at: Rect2, others: Array[Rect2]) -> Vector2:
	var most := Vector2.ZERO
	for o in others:
		if at.intersects(o):
			most = most.max(at.intersection(o).size)
	return most


## A cave says its name, how hard it is and a warning: friends' lines make room, and the words for sounds stay clear.
func test_a_caves_name_covers_nobodys_words() -> void:
	var m := await start()
	m.set_process(false)
	m.hud._card.hide() # with nothing to do on the left, what friends wrote reaches highest
	Settings.put("captions", "all")
	var heard: SoundCaptions = Hearing.find_children("*", "SoundCaptions", true, false)[0]
	var caves: Dictionary = GameData.table("caves")
	await each_size(func(at: String) -> void:
		for i in 6:
			m.hud.told("Isolde", "I am at the mouth of the cave with two bandages left, come when you can")
		for r: SoundCaptions.Row in heard._rows:
			r.label.text = "[something chitters, behind]"
			r.left = 100.0
		for id: String in caves:
			var c: Dictionary = caves[id]
			m.hud.finished(c.name, "%s · Lv %d–%d" % [GameData.table("cave_rules").caves.CAVE_TIERS[c.tier].name, c.level[0], c.level[1]], preload("res://scripts/dig/caves.gd").warning(c, 1), 4.5)
			await frames(3)
			var name_ := m.hud._banner.get_global_rect()
			check(m.hud._banner.is_visible_in_tree(), "%s, %s: it is told" % [at, id])
			same(meets(name_, plates(m.hud._chat)), Vector2.ZERO, "%s, %s: clear of what friends wrote" % [at, id])
			same(meets(name_, plates(heard._stack)), Vector2.ZERO, "%s, %s: clear of the words for sounds" % [at, id])
			check(plates(m.hud._chat).size() > 0, "%s, %s: and the newest of the friends' lines is there" % [at, id])
		m.hud.hush(true)
		await frames(3)
		check(plates(m.hud._chat).size() > 1, at + ": the older lines are back after it"))
	for r: SoundCaptions.Row in heard._rows:
		r.left = 0.0
	Settings.put("captions", "speech")
	await stop(m)


## Somebody speaks at length while the place to go to is out of view, on either side.
func test_the_way_mark_covers_no_speech() -> void:
	var m := await start()
	m.set_process(false)
	var way: Waymark = m.hud._mark
	await each_size(func(at: String) -> void:
		for side: float in [-1.0, 1.0]:
			m.hud.mark(m.player.global_position + m.player.camera.global_basis.x * side * 900.0)
			m.hud.say("Take the pick to the copper hill, and mind the edge of the old working: the ground there is not what it was before the bell rang.", 30.0, "Tanic")
			await frames(3)
			var speech := m.hud._line_plate.get_global_rect()
			check(way.is_visible_in_tree() and way._side == side, "%s, side %d: it waits there" % [at, side])
			same(way.modulate.a > 0.0, not speech.intersects(way.covers()), "%s, side %d: there unless it would cover what is said" % [at, side])
			check(get_viewport().get_visible_rect().encloses(way.covers()), "%s, side %d: and whole on the screen" % [at, side])
			m.hud.hush()
			await frames(3)
			same(way.modulate.a, 1.0, "%s, side %d: and back after it" % [at, side]))
	await stop(m)
