extends Suite
## Coming into another part of the land, its name is told: in the web game's words, at its borders, and not again too soon.
##   godot --headless --fixed-fps 60 --path native-godot res://tests/one_suite.tscn -- tests/hud/test_place_names.gd


func told(m: Main) -> Array:
	if m.hud._place.is_visible_in_tree():
		return [m.hud._place._name.text, m.hud._place._words.text]
	if not m.hud._banner.is_visible_in_tree():
		return []
	return m.hud._banner_rows.get_children().filter(func(l: Label) -> bool: return not l.is_queued_for_deletion()).map(func(l: Label) -> String: return l.text)


func test_the_borders_are_the_web_games() -> void:
	for t: Array in [[1.5, -22, "hearthfen"], [0, 33, "hearthfen"], [0, 35, "forest"], [0, 151, "castle"], [50, 10, "bridge"], [50, 40, "forest"],
			[80, 100, "bridge"], [93, 0, "gate"], [109, 0, "kingdom"], [1200, 10, "dungeon"], [1200, 100, "nursery"]]:
		same(Regions.at(t[0], t[1]), t[2], "%d, %d" % [t[0], t[1]])
	var r := Regions.new()
	same(r.come(0, 0, 0), ["Hearthfen", "A clearing, not a town"], "a name and a line")
	same(r.come(5, 0, 1000), [], "not while we stay")
	same(r.come(0, 60, 2000)[0], "The Giant Forest", "the next place")
	same(r.come(0, 0, 50000), [], "back within a minute and a half: we know")
	same(r.come(0, 60, 60000), [], "and there")
	same(r.come(0, 0, 150000)[0], "Hearthfen", "later it is told again")


func test_it_is_told_in_the_game() -> void:
	var m := await start()
	for i in 90:
		if told(m):
			break
		await frames(1)
	same(told(m), ["Hearthfen", "A clearing, not a town"], "where the journey begins")
	m.hud.finished("First notice done", "35 XP", "Next: Take a pick", 60.0)
	m.player.global_position = Vector3(50, m.world.wilds.shape.height(50, 0) + 0.3, 0) # away from Cookie, whose bar would take the place
	await frames(60)
	check(m.player.hp > 0.0, "the hero stands in the forest")
	same(told(m).slice(0, 1), ["First notice done"], "what was paid is read first")
	m.hud.hush(true)
	await frames(60)
	same(told(m), ["The Giant Forest", "Old green. Honey light."], "then the forest's name")
	m.hud.finished("First notice done", "35 XP", "Next: Take a pick", 60.0)
	await frames(2)
	same(told(m)[0], "First notice done", "pay that comes meanwhile takes its place")
	m.hud.hush(true)
	await frames(2)
	same(told(m), [], "and that is that")
	m.hud.place("Hearthfen", "A clearing, not a town")
	await frames(260)
	same(told(m), [], "it goes by itself")
	await stop(m)


## Small, and clear of friends' lines and the words for sounds, with any letters and any edge.
func test_the_plate_keeps_to_itself() -> void:
	get_window().size = Vector2i(1920, 1080)
	var m := await start()
	m.set_process(false)
	m.hud._card.hide() # what friends wrote reaches highest then
	Settings.put("captions", "all")
	var heard: SoundCaptions = Hearing.find_children("*", "SoundCaptions", true, false)[0]
	for text: int in [80, 100, 120, 140]:
		for edge: int in [0, 5, 10]:
			Settings.put("hud_scale", text)
			Settings.put("safe_area", edge)
			for i in 6:
				m.hud.told("Isolde", "I am at the mouth of the cave with two bandages left, come when you can")
			for r: SoundCaptions.Row in heard._rows:
				r.label.text = "[something chitters, behind]"
				r.left = 100.0
			for region: String in ["hearthfen", "forest", "castle", "bridge", "gate", "nursery"]:
				var what := "%s, letters %d, edge %d: " % [region, text, edge]
				var t := Regions.title(region)
				m.hud.place(t[0], t[1])
				await frames(4)
				var at := m.hud._place.get_global_rect()
				check(m.hud._place.is_visible_in_tree() and m.hud._safe.get_global_rect().encloses(at), what + "inside")
				check(at.size.x <= m.hud._place.room + 0.5, what + "no wider than its room: %s of %s" % [at.size.x, m.hud._place.room])
				for box: Control in [m.hud._left, m.hud._chat, heard._stack, m.hud._radar]:
					for c: Control in ([box] if box in [m.hud._left, m.hud._radar] else box.get_children()):
						check(not c.is_visible_in_tree() or c.modulate.a == 0.0 or not c.get_global_rect().intersects(at), what + "clear of " + str(c.name))
	for r: SoundCaptions.Row in heard._rows:
		r.left = 0.0
	Settings.reset("Interface")
	Settings.reset("Screen")
	Settings.put("captions", "speech")
	await stop(m)
