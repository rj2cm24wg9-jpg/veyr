extends Suite
## Each of Cookie's moves is heard as in the browser game (web/src/game/play/boss.ts), so that it can be told by ear.

var _heard: Array[StringName] = []


func _on_heard(cue: StringName, _at: Variant) -> void:
	_heard.append(cue)


func test_every_move_has_its_own_sound() -> void:
	var m := await start()
	var b := m.boss as BossFoe
	for f: SliceFoe in get_tree().get_nodes_in_group("foes"):
		if f != b:
			f.set_physics_process(false)
	Sound.heard.connect(_on_heard)
	# move, what warns of it, what it sounds like when it comes
	for row: Array in [["peck", &"clack", &"squeak"], ["slide", &"clack", &"swing_heavy"], ["spin", &"clack", &"wind"],
			["beam", &"beam", &"beam"], ["slam", &"charge", &"thud"], ["call", &"bell_660", &"bell_880"]]:
		m.player.hp = 100.0
		m.player.global_position = b._post + Vector3(3, 0.1, 3) # near enough for the small bell
		b.global_position = b._post
		b.state = SliceFoe.CHASE
		b._cool = 99.0
		b._call_in = 99.0
		await frames(10)
		_heard.clear()
		b._show_move(row[0])
		while b.state == SliceFoe.TELL:
			await frames(1)
			if b.state == SliceFoe.TELL and b._clock < 0.5:
				check(row[1] in _heard or b._clock < 0.1, "%s: %s warns of it, %s" % [row[0], row[1], _heard])
		if row[0] == "call":
			check(_heard.count(&"bell_880") >= 6, "the bell goes on ringing: %s" % [_heard])
		else:
			var want := 2 if row[1] == row[2] else 1
			for i in 90:
				if _heard.count(row[2]) >= want:
					break
				await frames(1)
			check(_heard.count(row[2]) >= want, "%s: %s when it comes, %s" % [row[0], row[2], _heard])
			check(row[0] == "peck" or not &"squeak" in _heard, "%s: no beak in it" % row[0])
		for f: SliceFoe in b.standing():
			f.queue_free()
	Sound.heard.disconnect(_on_heard)
	await stop(m)


func test_a_toy_that_falls_is_no_ticking_key() -> void:
	var m := await start()
	var b := m.boss as BossFoe
	for f: SliceFoe in get_tree().get_nodes_in_group("foes"):
		if f != b:
			f.set_physics_process(false)
	m.player.global_position = b._post + Vector3(3, 0.1, 3)
	b.state = SliceFoe.CHASE
	b._cool = 99.0
	b._call_in = 99.0
	await frames(10)
	Sound.heard.connect(_on_heard)
	_heard.clear()
	b.drop(b._post + Vector3(-4, 0, 3), 1.7, 0.5, 0.0)
	await frames(20)
	check(not &"toy_lands" in _heard, "nothing while it falls")
	await frames(20)
	same(_heard.count(&"toy_lands"), 1, "it lands with a clack: %s" % [_heard])
	check(not &"thud" in _heard and not &"clack" in _heard, "and with nothing else")
	same(Sound.bank.cues[&"toy_lands"].layers, Sound.bank.cues[&"clack"].layers, "the browser game's sound for it")
	check(not SoundCaptions.WORDS.has(SoundCaptions.kind_of(&"toy_lands", b._post)), "no caption warns of a peck")
	Sound.heard.disconnect(_on_heard)
	await stop(m)


func test_a_called_toy_breaks() -> void:
	var m := await start()
	var b := m.boss as BossFoe
	for f: SliceFoe in get_tree().get_nodes_in_group("foes"):
		f.set_physics_process(false)
	m.player.global_position = b._post + Vector3(3, 0.1, 3)
	b.call_up("soldier", 1, 4.0)
	await frames(5)
	var toy: SliceFoe
	for f: SliceFoe in get_tree().get_nodes_in_group("foes"):
		if f.kind == "soldier":
			toy = f
	check(toy != null, "he called one")
	toy.set_physics_process(false)
	Sound.heard.connect(_on_heard)
	_heard.clear()
	toy._enter(SliceFoe.STRIKE)
	await frames(3)
	same(_heard.count(&"swing_light"), 1, "its bayonet swings: %s" % [_heard])
	check(not &"clack" in _heard, "and no key ticks in it")
	_heard.clear()
	toy.fall()
	await frames(5)
	same(_heard.count(&"toy_lands"), 1, "it falls apart with a clack: %s" % [_heard])
	check(not &"clack" in _heard, "that no caption takes for a warning")
	Sound.heard.disconnect(_on_heard)
	await stop(m)
