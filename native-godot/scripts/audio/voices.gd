extends Node
## Speech, ready for recordings that do not exist yet. A line has an id (speaker and words, as the voice branch names
## it); say() raises its subtitle and plays a recording only when one is on disk, so nothing pretends to be voiced.

## speaker is the name the player reads ("" for the telling of a fight), channel is "voice" or "boss".
signal subtitle(speaker: String, text: String, seconds: float, channel: String, line_id: String)

const Fetch := preload("fetch.gd")

const DATA := "res://audio/data/voice_lines.json"
const TALK := 8
const BOSS := 2
## A recording that arrives later than this is left unsaid.
const LATE_TALK := 1.5
const LATE_BOSS := 1.2


class Mouth:
	var placed: AudioStreamPlayer3D
	var flat: AudioStreamPlayer
	var who := ""
	var boss := false
	var path := ""
	var at := Vector3.ZERO
	var is_placed := false
	var waited := 0.0

	func playing() -> bool:
		return placed.playing or flat.playing

	func stop() -> void:
		placed.stop()
		flat.stop()


var lines: Dictionary
var names: Dictionary
## Where recordings will live: <folder>/<speaker>/<key>.ogg
var folder := "res://audio/voice"
var ear: Callable

var _mouths: Array[Mouth] = []
var _spaces: RegEx


func _ready() -> void:
	var data: Dictionary = JSON.parse_string(FileAccess.get_file_as_string(DATA))
	lines = data.lines
	names = data.names
	for i in TALK + BOSS:
		var m := Mouth.new()
		m.boss = i >= TALK
		m.placed = AudioStreamPlayer3D.new()
		m.placed.bus = &"Voice"
		m.placed.attenuation_model = AudioStreamPlayer3D.ATTENUATION_DISABLED
		m.placed.attenuation_filter_db = 0.0
		m.flat = AudioStreamPlayer.new()
		m.flat.bus = &"Voice"
		add_child(m.placed)
		add_child(m.flat)
		_mouths.append(m)
	_spaces = RegEx.create_from_string("[\\s\\x{00A0}\\x{2000}-\\x{200A}\\x{2028}\\x{2029}\\x{202F}\\x{205F}\\x{3000}\\x{FEFF}]+")


## The id of a line from who says it and the words as the game shows them (web/src/voice/key.ts).
func line_id(who: String, text: String) -> String:
	var plain := text.replace("\u2018", "'").replace("\u2019", "'").replace("\u201c", "\"").replace("\u201d", "\"").replace("\u2026", "...")
	plain = _spaces.sub(plain, " ", true).strip_edges()
	var all := who + "|" + plain
	var h := 0x811c9dc5
	for i in all.length():
		var c := all.unicode_at(i)
		# the web counts in UTF-16, where a character past U+FFFF is two
		if c > 0xFFFF:
			h = _mix(h, 0xD800 + ((c - 0x10000) >> 10))
			c = 0xDC00 + ((c - 0x10000) & 0x3FF)
		h = _mix(h, c)
	var key := ""
	for i in 7:
		key = "0123456789abcdefghijklmnopqrstuvwxyz"[h % 36] + key
		h /= 36
	return who + "/" + key


func _mix(h: int, unit: int) -> int:
	return ((h ^ unit) * 0x01000193) & 0xFFFFFFFF


## Raises the line's subtitle; true when a recording of it will play.
func say(id: String, at: Variant = null) -> bool:
	if not lines.has(id):
		return false
	var line: Array = lines[id]
	var who := id.get_slice("/", 0)
	var boss := int(line[2]) == 1
	subtitle.emit(str(names.get(who, "")), str(line[0]), float(line[1]), "boss" if boss else "voice", id)
	var path := "%s/%s.ogg" % [folder, id]
	if not ResourceLoader.exists(path):
		return false
	var m := _mouth(who, boss)
	m.who = who
	Fetch.give_up(m.path)
	m.path = path
	m.is_placed = at is Vector3
	if m.is_placed:
		m.at = at
	m.waited = 0.0
	ResourceLoader.load_threaded_request(path)
	return true


## One mouth each: a speaker's new line takes over from their last.
func _mouth(who: String, boss: bool) -> Mouth:
	var free: Mouth = null
	for m in _mouths:
		if m.boss != boss:
			continue
		if m.who == who:
			m.stop()
			return m
		if free == null and not m.playing() and m.path == "":
			free = m
	if free:
		return free
	var first := _mouths[TALK if boss else 0]
	first.stop()
	return first


## What is being said now, for ducking: 0 nobody, 1 talk, 2 a boss.
func speaking() -> int:
	var n := 0
	for m in _mouths:
		if m.playing():
			n = maxi(n, 2 if m.boss else 1)
	return n


func stop_all() -> void:
	for m in _mouths:
		m.stop()
		Fetch.give_up(m.path)
		m.path = ""
		m.who = ""


func update(delta: float) -> void:
	for m in _mouths:
		if m.path == "":
			continue
		m.waited += delta
		var state := ResourceLoader.load_threaded_get_status(m.path)
		if state == ResourceLoader.THREAD_LOAD_IN_PROGRESS:
			continue
		var path := m.path
		m.path = ""
		if state != ResourceLoader.THREAD_LOAD_LOADED:
			continue
		var stream: AudioStream = ResourceLoader.load_threaded_get(path)
		if m.waited > (LATE_BOSS if m.boss else LATE_TALK):
			continue
		if m.is_placed:
			m.placed.stream = stream
			m.placed.position = m.at
			# a voice carries further than a footstep, a boss fills his arena (web/src/voice/speaker.ts REACH)
			var reference := 14.0 if m.boss else 4.0
			var rolloff := 0.8 if m.boss else 1.0
			var d: float = m.at.distance_to(ear.call())
			m.placed.volume_db = linear_to_db(reference / (reference + rolloff * (maxf(d, reference) - reference)))
			m.placed.play()
		else:
			m.flat.stream = stream
			m.flat.play()
