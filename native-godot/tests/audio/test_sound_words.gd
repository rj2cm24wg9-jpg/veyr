extends Suite
## Which words make way when more is heard than there is room for (web/src/audio/cues.ts makesWay): a warning is never pushed
## off the television by a bell or a bird.

var _words: SoundCaptions


func test_a_warning_outlasts_what_is_harmless() -> void:
	await _hear(["shriek", "crow", "owl"])
	await _hear(["bell_110"])
	_up(["A shriek", "An owl, far off", "A bell"], "the oldest that is no warning goes, not the older shriek")
	_done()


func test_nothing_harmless_comes_between_warnings() -> void:
	await _hear(["shriek", "growl", "draw"])
	await _hear(["thunder"])
	_up(["A shriek", "A growl", "A bowstring, drawn back"], "three warnings stay as they are")
	_done()


func test_a_new_warning_always_shows() -> void:
	await _hear(["shriek", "growl", "draw"])
	await _hear(["roar"])
	_up(["A growl", "A bowstring, drawn back", "A roar"], "the oldest warning makes way for a new one")
	_done()


func test_every_warning_of_the_web_game_is_one_here() -> void:
	for kind: String in ["growl", "howl", "shriek", "screech", "chitter", "gurgle", "roar", "wail", "draw"]:
		check(SoundCaptions.WARNINGS.has(kind) and SoundCaptions.WORDS.has(kind), kind)


## Heard one after another, a few frames between.
func _hear(kinds: Array[String]) -> void:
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
