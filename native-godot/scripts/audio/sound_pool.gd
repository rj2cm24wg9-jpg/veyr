extends Node
## Every player there will ever be for short sounds, made once. A cue has a limit of its own; when the pool is full
## the least important, oldest sound gives way, and a sound less important than all of them is not played.

const Bank := preload("sound_bank.gd")
const PLACED := 32
const FLAT := 16
const VOICES := PLACED + FLAT

var _placed: Array[AudioStreamPlayer3D] = []
var _flat: Array[AudioStreamPlayer] = []
## Per voice, placed ones first: which cue, how much it matters, which play() it belongs to, and whether it counts.
var _cue: Array[StringName] = []
var _pri := PackedInt32Array()
var _serial := PackedInt64Array()
var _lead := PackedByteArray()
var _next := 0
## Sounds that found no room, for the tests and the debug overlay.
var dropped := 0


func _ready() -> void:
	for i in PLACED:
		var p := AudioStreamPlayer3D.new()
		# distance is worked out by the director, by the web game's own rule; the player only pans
		p.attenuation_model = AudioStreamPlayer3D.ATTENUATION_DISABLED
		p.attenuation_filter_db = 0.0
		p.max_db = 12.0
		p.max_polyphony = 1
		add_child(p)
		_placed.append(p)
	for i in FLAT:
		var p := AudioStreamPlayer.new()
		add_child(p)
		_flat.append(p)
	_cue.resize(VOICES)
	_pri.resize(VOICES)
	_serial.resize(VOICES)
	_lead.resize(VOICES)


func playing(i: int) -> bool:
	return _placed[i].playing if i < PLACED else _flat[i - PLACED].playing


## How many of one cue are sounding.
func count(id: StringName) -> int:
	var n := 0
	for i in VOICES:
		if _lead[i] == 1 and _cue[i] == id and playing(i):
			n += 1
	return n


func busy() -> int:
	var n := 0
	for i in VOICES:
		if playing(i):
			n += 1
	return n


## A number for one new sound of this cue, after making room under its limit.
func claim(cue: Bank.Cue) -> int:
	while count(cue.id) >= cue.limit:
		var oldest := -1
		for i in VOICES:
			if _lead[i] == 1 and _cue[i] == cue.id and playing(i) and (oldest < 0 or _serial[i] < _serial[oldest]):
				oldest = i
		_stop(_serial[oldest])
	_next += 1
	return _next


## One layer of a sound. `at` counts only when `placed`.
func start(serial: int, cue: Bank.Cue, lead: bool, stream: AudioStream, volume_db: float, rate: float, placed: bool, at: Vector3) -> bool:
	var from := 0 if placed else PLACED
	var to := PLACED if placed else VOICES
	var free := -1
	var weakest := -1
	for i in range(from, to):
		if not playing(i):
			free = i
			break
		if _serial[i] != serial and (weakest < 0 or _pri[i] < _pri[weakest] or (_pri[i] == _pri[weakest] and _serial[i] < _serial[weakest])):
			weakest = i
	if free < 0:
		if weakest < 0 or _pri[weakest] > cue.pri:
			dropped += 1
			return false
		free = weakest
		_stop(_serial[weakest])
	_cue[free] = cue.id
	_pri[free] = cue.pri
	_serial[free] = serial
	_lead[free] = 1 if lead else 0
	if placed:
		var p := _placed[free]
		p.stream = stream
		p.volume_db = volume_db
		p.pitch_scale = rate
		p.bus = cue.bus
		p.position = at
		p.play()
	else:
		var p := _flat[free - PLACED]
		p.stream = stream
		p.volume_db = volume_db
		p.pitch_scale = rate
		p.bus = cue.bus
		p.play()
	return true


func _stop(serial: int) -> void:
	for i in VOICES:
		if _serial[i] == serial:
			if i < PLACED:
				_placed[i].stop()
			else:
				_flat[i - PLACED].stop()
			_lead[i] = 0


func stop_all() -> void:
	for i in VOICES:
		if i < PLACED:
			_placed[i].stop()
		else:
			_flat[i - PLACED].stop()
		_lead[i] = 0


## Stops every player and lets its stream go, for quitting.
func release() -> void:
	stop_all()
	for p in _placed:
		p.stream = null
	for p in _flat:
		p.stream = null
