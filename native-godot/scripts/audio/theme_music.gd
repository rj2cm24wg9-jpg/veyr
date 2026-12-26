extends Node
## The synthesised themes (web/src/game/engine/music.ts), played as the loops the build renders from it: a base and,
## for most, a stem of the layers a fight brings in, locked together and faded by how hard the fight is.

const Fetch := preload("fetch.gd")

const ROOT := "res://audio/"
## These take the music at once; anything else has to be wanted for a moment first.
const BOSS_THEMES: Array[StringName] = [&"cookie", &"boe", &"finlay", &"grave_king", &"rite"]
const SETTLE := 1.6
const STOP_AFTER := 5.0


class Loop:
	var base: String
	var base_gain := 1.0
	var fight := ""
	var fight_gain := 0.0


class Deck:
	var player: AudioStreamPlayer
	var mix: AudioStreamSynchronized
	var id := &""
	var theme: Loop
	var level := 0.0
	var to := 0.0
	## time constant of the fade, seconds
	var tc := 1.0
	var stop_in := -1.0


var themes: Dictionary[StringName, Loop] = {}
## The theme sounding (or being fetched), &"" for none.
var playing := &""
var intensity := 0.0

var _decks: Array[Deck] = []
var _cur: Deck
var _want := &""
var _want_since := 0.0
var _now := 0.0
var _pending: Loop


func setup(table: Dictionary) -> void:
	for id: String in table.themes:
		var d: Dictionary = table.themes[id]
		var t := Loop.new()
		t.base = ROOT + str(d.base[0])
		t.base_gain = float(d.base[1])
		if d.fight != null:
			t.fight = ROOT + str(d.fight[0])
			t.fight_gain = float(d.fight[1])
		themes[id] = t
	for i in 2:
		var deck := Deck.new()
		deck.mix = AudioStreamSynchronized.new()
		deck.player = AudioStreamPlayer.new()
		deck.player.bus = &"Music"
		add_child(deck.player)
		_decks.append(deck)


## Every frame. `id` is &"" for silence on this side.
func update(delta: float, id: StringName, fight: float) -> void:
	_now += delta
	intensity += (clampf(fight, 0.0, 1.0) - intensity) * (1.0 - pow(0.95, delta * 60.0))
	if id != _want:
		_want = id
		_want_since = _now
	var settle := 0.0 if BOSS_THEMES.has(id) or id == &"ending" or id == &"title" or playing == &"" else SETTLE
	if id != playing and _now - _want_since >= settle:
		_switch(id)
	if _pending:
		_begin_when_loaded()
	for d in _decks:
		if d.id == &"":
			continue
		d.level += (d.to - d.level) * (1.0 - exp(-delta / d.tc))
		d.player.volume_db = linear_to_db(maxf(d.level, 0.00001))
		if d.theme.fight != "" and d.mix.stream_count > 1:
			d.mix.set_sync_stream_volume(1, linear_to_db(maxf(intensity * d.theme.fight_gain, 0.00001)))
		if d.stop_in >= 0.0:
			d.stop_in -= delta
			if d.stop_in < 0.0:
				_free_deck(d)


func _switch(id: StringName) -> void:
	if _cur:
		_cur.to = 0.0
		_cur.tc = 0.25 if BOSS_THEMES.has(id) else 0.9
		_cur.stop_in = STOP_AFTER
		_cur = null
	playing = id
	_give_up()
	if id == &"" or not themes.has(id):
		return
	_pending = themes[id]
	ResourceLoader.load_threaded_request(_pending.base)
	if _pending.fight != "":
		ResourceLoader.load_threaded_request(_pending.fight)


func _give_up() -> void:
	if _pending:
		Fetch.give_up(_pending.base)
		Fetch.give_up(_pending.fight)
	_pending = null


func _ready_to_get(path: String) -> bool:
	return path == "" or ResourceLoader.load_threaded_get_status(path) != ResourceLoader.THREAD_LOAD_IN_PROGRESS


func _begin_when_loaded() -> void:
	if not (_ready_to_get(_pending.base) and _ready_to_get(_pending.fight)):
		return
	var d := _decks[0] if _decks[0].id == &"" or (_decks[1].id != &"" and _decks[0].level <= _decks[1].level) else _decks[1]
	_free_deck(d)
	var base: AudioStreamOggVorbis = ResourceLoader.load_threaded_get(_pending.base)
	base.loop = true
	d.mix.stream_count = 2 if _pending.fight != "" else 1
	d.mix.set_sync_stream(0, base)
	d.mix.set_sync_stream_volume(0, linear_to_db(_pending.base_gain))
	if _pending.fight != "":
		var fight: AudioStreamOggVorbis = ResourceLoader.load_threaded_get(_pending.fight)
		fight.loop = true
		d.mix.set_sync_stream(1, fight)
		d.mix.set_sync_stream_volume(1, linear_to_db(maxf(intensity * _pending.fight_gain, 0.00001)))
	d.theme = _pending
	d.id = playing
	d.level = 0.0001
	d.to = 1.0
	d.tc = 0.3 if BOSS_THEMES.has(playing) else 1.2
	d.stop_in = -1.0
	d.player.stream = d.mix
	d.player.volume_db = linear_to_db(d.level)
	d.player.play()
	_cur = d
	_pending = null


func stop_all() -> void:
	for d in _decks:
		_free_deck(d)
	_give_up()
	playing = &""


func _free_deck(d: Deck) -> void:
	if d.id == &"":
		return
	d.player.stop()
	d.player.stream = null
	for i in d.mix.stream_count:
		d.mix.set_sync_stream(i, null)
	d.id = &""
	d.level = 0.0
	d.stop_in = -1.0
	if _cur == d:
		_cur = null
