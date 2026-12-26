extends Suite
## Which words make way when more is heard than there is room for (web/src/audio/cues.ts makesWay): a warning is never pushed
## off the television by a bell or a bird.

var _words: SoundCaptions


func test_a_warning_outlasts_what_is_harmless() -> void:
	await _hear(["shriek", "crow", "owl"])
	await _hear(["bell_110"])
	_up(["[a shriek]", "[an owl, far off]", "[a bell]"], "the oldest that is no warning goes, not the older shriek")
	_done()


func test_nothing_harmless_comes_between_warnings() -> void:
	await _hear(["shriek", "growl", "draw"])
	await _hear(["thunder"])
	_up(["[a shriek]", "[growl]", "[a bowstring, drawn back]"], "three warnings stay as they are")
	_done()


func test_a_new_warning_always_shows() -> void:
	await _hear(["shriek", "growl", "draw"])
	await _hear(["roar"])
	_up(["[growl]", "[a bowstring, drawn back]", "[a roar]"], "the oldest warning makes way for a new one")
	_done()


func test_every_warning_of_the_web_game_is_one_here() -> void:
	for kind: String in ["growl", "howl", "shriek", "screech", "chitter", "gurgle", "roar", "wail", "draw"]:
		check(SoundCaptions.WARNINGS.has(kind) and SoundCaptions.WORDS.has(kind), kind)


func test_the_key_in_cookies_back_is_told_every_time() -> void:
	await _hear(["clack", "clack", "clack"])
	_up(["[brass key ticking]"], "many ticks are one line")
	await frames(90)
	await _hear(["squeak"])
	await _hear(["clack"])
	_up(["[a squeak of springs]", "[brass key ticking]"], "and the next peck is told again")
	check(_words._rows[0].left > 3.0, "for its whole time")
	_done()


## A goblin strikes again well within six seconds, and with the sound off its blow has to be read every time.
func test_a_blow_is_told_every_time() -> void:
	for kind: String in ["growl", "draw"]:
		await _hear([kind])
		await frames(100)
		var left: float = _words._rows[0].left
		await _hear([kind])
		check(_words._rows[0].left > left + 1.0, "%s, the next blow" % kind)
		same(_words.shown().size(), 1, "%s, in one line" % kind)
		_done()


func test_what_comes_from_under_the_hill() -> void:
	var here := Sound.ear()
	same(SoundCaptions.kind_of(&"thud", here + Vector3.DOWN * 3.6), "knocks", "three knocks")
	same(SoundCaptions.kind_of(&"thud", here + Vector3(9, -9.6, 0)), "picks", "the miners after the bell")
	same(SoundCaptions.kind_of(&"gather_rock", here + Vector3(9, -9.6, 0)), "picks", "the same, as a pick")
	check(not SoundCaptions.WORDS.has(SoundCaptions.kind_of(&"thud", here + Vector3.DOWN)), "a foe that falls is no knock")
	check(not SoundCaptions.WORDS.has(SoundCaptions.kind_of(&"gather_rock", here)), "nor is one's own pick news")
	same(SoundCaptions.kind_of(&"second_bell", null), "second_bell", "the village's bell")
	same(SoundCaptions.kind_of(&"bell_660", null), "bell_660", "is not Cookie's")


func test_every_word_belongs_to_a_sound() -> void:
	for kind: String in SoundCaptions.WORDS:
		check(kind in ["box", "bell", "knocks", "picks"] or Sound.bank.cues.has(StringName(kind)), kind)


func test_three_steps() -> void:
	Settings.reset(Settings.ALL.captions.page)
	same(Settings.text("captions"), "Speech", "a new player reads what is said")
	Settings.put("captions", "all")
	await _hear(["shriek"])
	Settings.put("captions", "speech")
	same(_words.shown().size(), 0, "without All sounds they go")
	_words._on_heard(&"growl", null)
	same(_words.shown().size(), 0, "and stay away")
	_done()


func test_who_turned_subtitles_off_keeps_them_off() -> void:
	for old: Array in [[false, "off"], [true, "speech"]]:
		var f := FileAccess.open(Settings.file, FileAccess.WRITE)
		f.store_string(JSON.stringify({"version": 1, "values": {"subtitles": old[0]}}))
		f.close()
		Settings.read()
		same(Settings.value("captions"), old[1], "from an older package")
	Settings.reset(Settings.ALL.captions.page)


func test_a_spoken_line_is_written_from_speech_on() -> void:
	var m := await start()
	m.hud.hush()
	for step: Array in [["off", false], ["speech", true], ["all", true]]:
		m.hud.say("", 0.0)
		Settings.put("captions", step[0])
		Sound.say("cookie/none") # an unknown line is not said
		Sound.subtitle.emit("Penn", "Mind the hives.", 4.0, "voice", "penn/x")
		same(m.hud._line.text == "Mind the hives." and m.hud._who.text == "Penn", step[1], step[0])
	await stop(m)


func test_captions_never_cover_speech() -> void:
	var m := await start()
	for size: int in [80, 100, 140]:
		for edge: int in [0, 5, 10]:
			Settings.put("hud_scale", size)
			Settings.put("safe_area", edge)
			await frames(3)
			m.hud.say("The hill has filled in since you were last here, and nobody in Hearthfen will say who it was that did it.", 9.0, "Penn")
			await _hear(["shriek", "growl", "draw"])
			var speech := m.hud._line_plate.get_global_rect()
			for r in _words._rows:
				check(r.left > 0.0 and not r.plate.get_global_rect().intersects(speech), "%d%% text, %d%% edge" % [size, edge])
			_done()
	Settings.reset(Settings.ALL.captions.page)
	await stop(m)


## Heard one after another, a few frames between.
func _hear(kinds: Array[String]) -> void:
	Settings.put("captions", "all")
	if _words == null:
		_words = SoundCaptions.new()
		add_child(_words)
	for kind in kinds:
		_words._on_heard(StringName(kind), null)
		await frames(4)


func _up(want: Array[String], what: String) -> void:
	var got := _words.shown()
	got.sort()
	want.sort()
	same(got, want, what)


func _done() -> void:
	_words.free()
	_words = null
