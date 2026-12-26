extends RefCounted
## audio/data/audio.json as typed things, with every short stream loaded at start: nothing is read from disk in play.
## A package can go without recordings whose licence waits for the owner (exclude_filter in export_presets.cfg): a cue then
## plays the takes that are there, or its `own` layers, a loop its line in `own_beds`: free recordings, or our synthesiser.

const DATA := "res://audio/data/audio.json"
const ROOT := "res://audio/"
## Sounds like another cue and means something else, so that captions can tell the two apart: a toy that lands or breaks is no ticking key.
const TWINS: Dictionary[StringName, StringName] = {&"toy_lands": &"clack"}


## One stream of a cue, with the takes it picks between.
class Layer:
	var streams: Array[AudioStreamOggVorbis] = []
	var gains := PackedFloat32Array()
	var gain := 1.0
	var flat := 1.0 ## and this much of it when it is played with no place
	var rate := 1.0
	var spread := 0.0
	var _last := -1

	## A take at random, never the one that played last (web/src/audio/samples.ts pickTake).
	func take() -> int:
		var n := streams.size()
		if n < 2:
			return 0
		var k := randi() % (n - 1) if _last >= 0 else randi() % n
		if _last >= 0 and k >= _last:
			k += 1
		_last = k
		return k


class Cue:
	var id: StringName
	var bus: StringName
	var pri := 5
	var limit := 4
	var positional := true
	## The least time between two of them, seconds (the creek's cues).
	var rest := 0.0
	var last_at := -1000.0
	var layers: Array[Layer] = []


var data: Dictionary
var cues: Dictionary[StringName, Cue] = {}
## Loop players' streams by name (amb_wind, fire, ...) and the gain that gives the web's level.
var beds: Dictionary[StringName, AudioStreamOggVorbis] = {}
var bed_gain: Dictionary[StringName, float] = {}
## Bytes of compressed sound held in memory by what was loaded here.
var held_bytes := 0

var _loaded: Dictionary[String, AudioStreamOggVorbis] = {}
var _absent: PackedStringArray


## `absent` are files to do without, for the tests.
func _init(absent := PackedStringArray()) -> void:
	_absent = absent
	data = JSON.parse_string(FileAccess.get_file_as_string(DATA))
	var table: Dictionary = data.cues
	for id: String in table:
		var c: Dictionary = table[id]
		var cue := Cue.new()
		cue.id = id
		cue.bus = c.bus
		cue.pri = int(c.pri)
		cue.limit = int(c.limit)
		cue.positional = c.positional
		cue.rest = float(c.get("rest", 0.0))
		cue.layers = _layers(c.layers)
		if c.has("own") and cue.layers.any(func(l: Layer) -> bool: return l.streams.is_empty()):
			cue.layers = _layers(c.own)
		cues[cue.id] = cue
	for id in TWINS:
		var like := cues[TWINS[id]]
		var twin := Cue.new()
		twin.id = id
		twin.bus = like.bus
		twin.pri = like.pri
		twin.limit = like.limit
		twin.positional = like.positional
		twin.layers = like.layers
		cues[id] = twin
	var loops: Dictionary = data.beds
	for id: String in loops:
		var f: Array = loops[id]
		if not there(f[0]):
			f = data.own_beds.get(id, f)
		if not there(f[0]):
			continue
		beds[id] = _stream(f[0], true)
		bed_gain[id] = float(f[1])


func there(file: String) -> bool:
	return not _absent.has(file) and ResourceLoader.exists(ROOT + file)


func _layers(from: Array) -> Array[Layer]:
	var out: Array[Layer] = []
	for l: Dictionary in from:
		var layer := Layer.new()
		layer.gain = float(l.gain)
		layer.flat = float(l.get("flat", 1.0))
		layer.rate = float(l.rate)
		layer.spread = float(l.spread)
		for f: Array in l.files:
			if there(f[0]):
				layer.streams.append(_stream(f[0], false))
				layer.gains.append(float(f[1]))
		out.append(layer)
	return out


func _stream(file: String, loop: bool) -> AudioStreamOggVorbis:
	if _loaded.has(file):
		return _loaded[file]
	var s: AudioStreamOggVorbis = load(ROOT + file)
	assert(s != null, "missing sound " + file)
	s.loop = loop
	for page: Array in s.packet_sequence.packet_data:
		for packet: PackedByteArray in page:
			held_bytes += packet.size()
	_loaded[file] = s
	return s
