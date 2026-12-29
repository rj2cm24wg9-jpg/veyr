extends Suite
## What keeps the HUD cheap to draw, as far as it can be seen without a screen. How many draw calls it comes to, and how long
## the game stands when something comes up, tests/hud/measure/hud_cost.tscn says.

const BOXES := {"PanelContainer": ["panel"], "ProgressBar": ["background", "fill"], "Button": ["normal", "hover", "pressed", "focus"]}


## The game on a television of 1080 lines: without a screen the window would be a few dots wide.
func start() -> Main:
	get_tree().root.size = Vector2i(1920, 1080)
	return await super()


func test_no_box_is_a_mesh_of_its_own() -> void:
	var m := await start()
	m.hud.say("Bring me flint from the creek.", 60.0, "Tanic")
	m.hud.told("Brannoc", "I am at the copper hill")
	m.hud.finished("First notice done", "35 XP", "Level 2", 60.0)
	m.show_screen("pause")
	await frames(3)
	var flat: Array[String] = []
	for c in _all(m.hud):
		for box: String in BOXES.get(c.get_class(), []):
			if (c as Control).get_theme_stylebox(box) is StyleBoxFlat:
				flat.append("%s, %s" % [m.hud.get_path_to(c), box])
	same(flat, [] as Array[String], "every one is a Plate, and they go to the graphics card together (Plate.of)")
	await stop(m)


func test_a_plate_takes_the_same_room() -> void:
	for f: StyleBoxFlat in [Hud._box(0.5, 0.0, 0, 8, 3), Hud._box(0.72, 1.0, 2, 4, 2), Hud._box(0.4, 0.25, 1, 0, 0), Hud._box(0.95, 0.55, 1, 14, 12)]:
		var p := Plate.of(f)
		check(p is Plate, "painted")
		same(p.get_minimum_size(), f.get_minimum_size(), "as large as its box")
		same([SIDE_LEFT, SIDE_TOP, SIDE_RIGHT, SIDE_BOTTOM].map(p.get_margin), [SIDE_LEFT, SIDE_TOP, SIDE_RIGHT, SIDE_BOTTOM].map(f.get_margin), "its words stand where they stood")
		var copy := p.duplicate() as Plate
		same([copy.bg_color, copy._piece, copy._wider], [f.bg_color, (p as Plate)._piece, (p as Plate)._wider], "and a copy of it")
	var shaded := Hud._box(0.5, 0.0, 0, 8, 3)
	shaded.shadow_size = 5
	same(Plate.of(shaded), shaded, "a box with a shadow stays what it is")


func test_a_plate_is_painted_as_its_box() -> void:
	var fill := Color(0.2, 0.1, 0.4, 0.5)
	var line := Color(1.0, 0.8, 0.0, 1.0)
	var piece := Plate.piece_of(fill, line, 3.0, 6.0)
	await frames(2)
	var at := func(x: float, y: float) -> Color: return Plate._dots.get_pixelv(Vector2i((piece.position + Vector2(x, y)) * Plate._fine))
	var mid := piece.size.x / 2.0
	var end := piece.size.x - Plate.PAD
	_alike(at.call(mid, mid), fill, "the middle")
	for p: Vector2 in [Vector2(mid, Plate.PAD + 1.5), Vector2(Plate.PAD + 1.5, mid), Vector2(mid, end - 1.5), Vector2(end - 1.5, mid)]:
		_alike(at.call(p.x, p.y), line, "the line at %s" % p)
	for p: Vector2 in [Vector2(Plate.PAD, Plate.PAD), Vector2(end - 0.5, Plate.PAD), Vector2(end - 0.5, end - 0.5), Vector2(Plate.PAD, end - 0.5)]:
		check(at.call(p.x, p.y).a < 0.01, "round at the corner %s" % p)
	check(at.call(mid, 0.0).a < 0.01, "clear round it, for a soft edge")


func test_the_picture_follows_the_size_of_the_text() -> void:
	var m := await start()
	var was := Plate._fine
	Settings.put("hud_scale", 140)
	await frames(2)
	check(Plate._fine > was, "finer for larger text: %d dots, then %d" % [was, Plate._fine])
	same(Plate._fine, Plate._fineness(), "as fine as the screen asks")
	Settings.put("hud_scale", 100)
	await frames(2)
	same(Plate._fine, was, "and back")
	await stop(m)


func test_there_is_always_room_for_another_box() -> void:
	var first := Plate.piece_of(Color.RED, Color.GREEN, 1.0, 4.0)
	for i in 300:
		Plate.piece_of(Color(i / 300.0, 0.5, 0.0), Color.GREEN, 1.0, 4.0)
	await frames(2)
	same(Plate.piece_of(Color.RED, Color.GREEN, 1.0, 4.0), first, "those that were there keep their place")
	same(Plate._dots.get_size(), Vector2i(Plate.ACROSS, Plate._tall) * Plate._fine, "the picture has grown")
	var last := Plate.piece_of(Color(299 / 300.0, 0.5, 0.0), Color.GREEN, 1.0, 4.0)
	_alike(Plate._dots.get_pixelv(Vector2i(last.get_center() * Plate._fine)), Color(299 / 300.0, 0.5, 0.0), "and the last is in it")


func test_only_what_changes_is_drawn_anew() -> void:
	var m := await start()
	await frames(30)
	var drawn := {}
	for c in _all(m.hud):
		if c is CanvasItem:
			c.draw.connect(func() -> void: drawn[c] = drawn.get(c, 0) + 1)
	await frames(60)
	# what changes while a hero stands still is the clock's minute turning (its plate and words drawn anew,
	# the words twice: set, then laid out) and the minimap's blips, asked four times a second and redrawn
	# only when one has moved half a metre: a handful of times in a second, and nothing else at all
	check(drawn.keys().all(func(c: CanvasItem) -> bool:
			return c == m.hud._minimap and drawn[c] <= 6 or c in [m.hud._clock_plate, m.hud._clock] and drawn[c] <= 2),
		"a hero who stands still: only the clock's minute and the minimap's blips: %s" % [drawn])
	var places := {}
	for i in 60:
		m.player.face(Vector3.FORWARD.rotated(Vector3.UP, i * TAU / 60.0))
		await frames(1)
		places[m.hud._mark.position] = true
	check(places.size() > 5, "the mark went past while the hero looked round")
	check(drawn.get(m.hud._mark, 0) <= 6, "drawn anew only as it changed sides: %d times" % drawn.get(m.hud._mark, 0))
	drawn.clear()
	m.player.global_position += (m.hud._mark.at - m.player.global_position).normalized() * 2.0
	await frames(3)
	check(drawn.has(m.hud._mark), "and as the way there grows shorter, for that is written under it")
	await stop(m)


func test_no_letter_is_painted_as_somebody_speaks() -> void:
	var m := await start()
	check(_all(m.hud).all(func(n: Node) -> bool: return not n is FirstLetters), "written once, and gone")
	var had := _painted(m)
	m.hud.say("Bring me flint from the creek, and I will show you what the edge is for.", 60.0, "Tanic")
	m.hud.finished("First notice done", "35 XP   12 crowns   Ember", "Level 2. Next: the copper hill", 60.0)
	m.hud.told("Brannoc", "Hello! Where are you?")
	await frames(3)
	check(m.hud._line_plate.visible and m.hud._banner.visible, "it is all to be seen")
	check(had > 1000, "%d letters are there from the start" % had)
	same(_painted(m) - had, 0, "and none is new")
	await stop(m)


## How many letters the engine keeps, in all sizes of the HUD's fonts.
func _painted(m: Main) -> int:
	var engine := TextServerManager.get_primary_interface()
	var fonts := {}
	for l in _all(m.hud):
		if l is Label:
			fonts[l.get_theme_font("font").get_rids()[0]] = true
	var n := 0
	for font: RID in fonts:
		for size_ in engine.font_get_size_cache_info(font):
			n += size_.glyphs
	return n


func test_the_credits_come_up_at_once() -> void:
	var m := await start()
	m.show_screen("credits")
	var want := Credits.rows().map(func(r: Array) -> String: return r[1])
	var most := 0
	var had := 0
	for i in 40:
		var now := _words(m.hud._list).reduce(func(n: int, t: String) -> int: return n + t.length(), 0) as int
		most = maxi(most, now - had)
		had = now
		await frames(1)
		if i == 1:
			check(m.hud._list.size.y > m.hud._scroll.size.y, "the first of them fill the page")
	check(most < 3000, "never more than %d letters in one frame" % most)
	same(_words(m.hud._list), want, "all of them, in their order")
	m.hud.open("credits")
	m.hud.open("pause")
	await frames(5)
	check(not _words(m.hud._list).any(func(t: String) -> bool: return t in want), "left early, none of them turns up in another screen")
	await stop(m)


func _alike(got: Color, want: Color, what: String) -> void:
	check(absf(got.r - want.r) < 0.01 and absf(got.g - want.g) < 0.01 and absf(got.b - want.b) < 0.01 and absf(got.a - want.a) < 0.01, "%s: got %s, want %s" % [what, got, want])


func _words(list: Node) -> Array:
	return list.get_children().filter(func(c: Node) -> bool: return c is Label).map(func(l: Label) -> String: return l.text)


func _all(n: Node) -> Array[Node]:
	var out: Array[Node] = [n]
	for c in n.get_children():
		out.append_array(_all(c))
	return out
