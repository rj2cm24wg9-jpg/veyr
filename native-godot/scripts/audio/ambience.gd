extends Node
## The beds under everything, by the rules of web/src/game/engine/audio.ts tick(): wind and its gusts, rain, birds by
## day and crickets by night, the river, the crypt, thunder, drips, voices far off and Cookie's music box.

const Bank := preload("sound_bank.gd")

## The thunder that follows a stroke of lightning, for the sky to flash by (web/src/game/Game.ts).
signal lightning

const BEDS: Array[StringName] = [&"amb_wind", &"wind_noise", &"moan_noise", &"amb_rain", &"amb_forest", &"amb_night", &"amb_water", &"amb_crypt", &"rain_noise", &"water_noise", &"leaf_noise"]
enum { WIND, WIND_NOISE, MOAN, RAIN, FOREST, NIGHT, WATER, CRYPT, RAIN_NOISE, WATER_NOISE, LEAF_NOISE }
## Time constants, seconds, as the web eases each bed.
const EASE: Array[float] = [0.8, 0.8, 1.2, 1.5, 1.5, 1.2, 0.3, 1.5, 1.5, 0.3, 0.6]
## The web game has no fire sound. This is how loud a hearth is beside it.
const FIRE_LEVEL := 1.4
const FIRE_REACH := 30.0
const BOX_STEP := 0.42
const HUSH := 0.0008

## Sound's own play(), so that the music box and far voices go through the same limits.
var play: Callable
var ear: Callable
var toward: Callable

# what the world says
var theme := &""
var region := ""
var indoor := false
var day := 1.0
## Rain and wind of the open sky, each 0..1, or -1 when the zone's own weather stands.
var sky_rain := -1.0
var sky_wind := -1.0
var sky_storm := 0.0
var water := 0.0
var box_level := 0.0
var box_rate := 1.0
var box_at: Variant = null
var fires := PackedVector3Array()
## Off when the sky makes its own lightning and calls Sound.thunder() itself.
var auto_lightning := true
## Off before the game is under way: nothing but the room's own tone.
var live := false

var level := PackedFloat32Array()
var target := PackedFloat32Array()

var _players: Array[AudioStreamPlayer] = []
var _gains := PackedFloat32Array()
var _fire: Array[AudioStreamPlayer3D] = []
var _clock := 0.0
var _far_next := 4.0
var _drip_next := 2.0
var _storm_next := 6.0
var _bolt_next := 6.0
var _thunder_in := -1.0
var _box := 0.0
var _box_next := 0.0
var _box_step := 0
var _box_cues: Dictionary[int, StringName] = {}
var _lullaby := PackedInt32Array()


func setup(bank: Bank) -> void:
	level.resize(BEDS.size())
	target.resize(BEDS.size())
	_gains.resize(BEDS.size())
	for i in BEDS.size():
		var p := AudioStreamPlayer.new()
		p.bus = &"Ambience"
		# one that is not in the package has no stream, stays silent, and its noise takes its place
		p.stream = bank.beds.get(BEDS[i])
		_gains[i] = bank.bed_gain.get(BEDS[i], 0.0)
		add_child(p)
		_players.append(p)
	for i in 2:
		var p := AudioStreamPlayer3D.new()
		p.bus = &"Ambience"
		p.stream = bank.beds[&"fire"]
		p.attenuation_model = AudioStreamPlayer3D.ATTENUATION_DISABLED
		p.attenuation_filter_db = 0.0
		p.max_db = 12.0
		p.set_meta("gain", bank.bed_gain[&"fire"])
		add_child(p)
		_fire.append(p)
	for n: float in bank.data.lullaby:
		_lullaby.append(int(n))
		_box_cues[int(n)] = StringName("box_%d" % int(n))


func stop_all() -> void:
	for p in _players:
		p.stop()
		p.stream = null
	for p in _fire:
		p.stop()
		p.stream = null


func thunder_in(seconds: float) -> void:
	_thunder_in = seconds


func update(delta: float) -> void:
	_clock += delta
	var t := _clock
	var gust := 0.55 + 0.3 * sin(t * 0.21) + 0.15 * sin(t * 0.53 + 1.3)
	var grave := theme == &"waste" or theme == &"citadel" or theme == &"grave_king"
	var storm := theme == &"keep" or theme == &"finlay"
	var forest := 1.0 if region == "forest" or region == "castle" else 0.0
	var rain_sky := maxf(sky_rain, 0.0) * (0.3 if indoor else 1.0)
	var wind_sky := maxf(sky_wind, 0.0) * (0.25 if indoor else 1.0)
	var rain := maxf(1.0 if storm else 0.0, rain_sky)
	var wind := (0.05 if indoor and not storm else (0.2 + forest * 0.2 + (0.2 if grave else 0.0)) * (0.5 + gust)) + wind_sky * 0.3 * (0.6 + gust)
	var light := clampf((day - 0.3) / 0.2, 0.0, 1.0)
	var chorus := clampf(0.62 + 0.28 * sin(t * 0.157 + 0.7) + 0.16 * sin(t * 0.09 + 2.1), 0.3, 1.0)
	var open := not indoor and not grave
	target[WIND] = wind * 0.9
	target[WIND_NOISE] = wind * (0.25 if _there(WIND) else 1.0)
	target[MOAN] = 0.5 * gust * (0.3 if _there(CRYPT) else 1.0) if grave else 0.0
	target[RAIN] = 0.6 * rain
	target[FOREST] = (0.07 + 0.2 * forest) * chorus * light * (1.0 - 0.85 * rain_sky) if open else 0.0
	target[NIGHT] = 0.3 * (1.0 - light) * (1.0 - 0.7 * rain_sky) if open else 0.0
	target[WATER] = 0.8 * water
	target[CRYPT] = 0.55 if grave or theme == &"kennel" else 0.0
	target[RAIN_NOISE] = 0.0 if _there(RAIN) else 0.16 * rain
	target[WATER_NOISE] = 0.0 if _there(WATER) else 0.35 * water
	target[LEAF_NOISE] = 0.07 * maxf(0.0, gust - 0.3) if not _there(FOREST) and not indoor and forest > 0.5 else 0.0
	for i in BEDS.size():
		var want := target[i] if live and _there(i) else 0.0
		level[i] += (want - level[i]) * (1.0 - exp(-delta / EASE[i]))
		var p := _players[i]
		if level[i] > HUSH:
			p.volume_db = linear_to_db(level[i] * _gains[i])
			if not p.playing:
				p.play(randf() * p.stream.get_length())
		elif p.playing:
			p.stop()
	_hearths()
	if not live:
		return
	_weather(delta, t, storm, grave)
	_music_box(delta, t)


func _there(bed: int) -> bool:
	return _players[bed].stream != null


## The two nearest fires are heard, by the web game's rule for distance.
func _hearths() -> void:
	var here: Vector3 = ear.call()
	var first := -1
	var second := -1
	var d1 := FIRE_REACH
	var d2 := FIRE_REACH
	for i in fires.size():
		var d := fires[i].distance_to(here)
		if d < d1:
			second = first
			d2 = d1
			first = i
			d1 = d
		elif d < d2:
			second = i
			d2 = d
	_hearth(0, first, d1)
	_hearth(1, second, d2)


func _hearth(n: int, which: int, d: float) -> void:
	var p := _fire[n]
	if which < 0 or not live:
		if p.playing:
			p.stop()
		return
	p.position = fires[which]
	p.volume_db = linear_to_db(FIRE_LEVEL * float(p.get_meta("gain")) * 2.0 / (2.0 + 1.2 * (maxf(d, 2.0) - 2.0)) * clampf((FIRE_REACH - d) / 6.0, 0.001, 1.0))
	if not p.playing:
		p.play(randf() * p.stream.get_length())


func _weather(delta: float, t: float, storm: bool, grave: bool) -> void:
	# a sky that is not reported storms on its own where the land always does
	if storm and sky_rain < 0.0 and t > _storm_next:
		_storm_next = t + 14.0 + randf() * 22.0
		_play(&"thunder", null, 1.0, 1.0)
	if auto_lightning and sky_storm > 0.3:
		_bolt_next -= delta
		if _bolt_next <= 0.0:
			var s := clampf(sky_storm, 0.0, 1.0)
			_bolt_next = (14.0 - 8.0 * s) + randf() * (22.0 - 12.0 * s)
			_thunder_in = 0.4 + randf() * 2.8
			lightning.emit()
	if _thunder_in >= 0.0:
		_thunder_in -= delta
		if _thunder_in < 0.0:
			_play(&"thunder", null, 1.0, 1.0)
	if theme == &"citadel" and t > _drip_next:
		_drip_next = t + 1.5 + randf() * 5.0
		_play(&"drip", null, 1.0, 1.0)
	if not indoor and t > _far_next:
		_far_next = t + 9.0 + randf() * 16.0
		if grave:
			_play(&"crow", null, 1.0, 1.0)
		elif day < 0.3 and randf() < 0.5:
			_play(&"owl", null, 1.0, 1.0)
		elif day < 0.3:
			var a := randf() * TAU
			var r := 35.0 + randf() * 35.0
			var here: Vector3 = ear.call()
			_play(&"wolf", here + Vector3(cos(a) * r, 0.0, sin(a) * r), 1.0, 1.0)


func _music_box(delta: float, t: float) -> void:
	_box += (box_level - _box) * (1.0 - exp(-delta / 0.4))
	if box_level > 0.01 and t > _box_next:
		_box_next = t + BOX_STEP / maxf(0.2, box_rate)
		_play(_box_cues[_lullaby[_box_step % _lullaby.size()]], toward.call(box_at) if box_at is Vector3 else null, _box, box_rate)
		_box_step += 1


func _play(cue: StringName, at: Variant, gain: float, pitch: float) -> void:
	play.call(cue, at, gain, pitch)
