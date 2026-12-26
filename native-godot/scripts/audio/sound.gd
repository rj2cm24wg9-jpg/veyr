extends Node
## Autoload "Sound": all of the game's sound, by the rules of the web game (web/src/game/engine/audio.ts and
## web/src/audio). Short sounds are loaded at start and play from a fixed pool; music is fetched on another thread.
## The game says what is happening (ambience, fight, music, water, play) and this decides what is heard.

## A line was said: see scripts/audio/voices.gd.
signal subtitle(speaker: String, text: String, seconds: float, channel: String, line_id: String)
## Lightning struck: flash now, the thunder follows by itself.
signal lightning
## A short sound began: which, and where it is (null when it has no place). For the words on the screen, and for tests.
signal heard(cue: StringName, at: Variant)

const Bank := preload("sound_bank.gd")
const Pool := preload("sound_pool.gd")
const Soundtrack := preload("soundtrack.gd")
const ThemeMusic := preload("theme_music.gd")
const Ambience := preload("ambience.gd")
const Voices := preload("voices.gd")
const Fetch := preload("fetch.gd")

## web/src/audio/audio02/engineBridge.ts SPATIAL: full to 2 m, falling by the inverse rule, unheard past 80 m.
const REFERENCE := 2.0
const ROLLOFF := 1.2
const CULL_DISTANCE := 80.0
const CULL_GAIN := 0.02

const DEFAULT_VOLUMES := {"master": 1.0, "music": 0.7, "ambience": 0.8, "sfx": 0.8, "voice": 1.0, "chat": 1.0}
const STEPS: Dictionary[String, StringName] = {"grass": &"step_grass", "dirt": &"step_dirt", "stone": &"step_stone", "wood": &"step_wood", "water": &"river_foot"}
## Ore, item and material names of what has a voice of its own; everything else struck is rock.
const GATHER: Dictionary[String, StringName] = {
	"wood": &"gather_wood", "fibre": &"gather_fibre", "iron": &"gather_iron", "copper": &"gather_copper", "flint": &"gather_flint",
	"mat_wood": &"gather_wood", "mat_fibre": &"gather_fibre", "mat_iron": &"gather_iron", "mat_copper": &"gather_copper", "mat_flint": &"gather_flint",
}
const SPENT: Dictionary[StringName, StringName] = {
	&"gather_wood": &"spent_wood", &"gather_fibre": &"spent_fibre", &"gather_iron": &"spent_iron",
	&"gather_copper": &"spent_copper", &"gather_flint": &"spent_flint", &"gather_rock": &"spent_rock",
}
## Every pitch the web game rings a bell at (tools/audio/cues.mjs BELLS).
const BELLS: Array[int] = [110, 125, 140, 150, 172, 194, 196, 216, 220, 294, 330, 392, 523, 660, 784, 880]
const DRIPS: Array[int] = [620, 740, 980]
## How far music and ambience lean back while somebody talks: [ambience, music] (web/src/voice/speaker.ts LEAN).
const LEAN := {"none": Vector2(1.0, 1.0), "talk": Vector2(0.6, 0.45), "boss": Vector2(0.6, 0.55), "near": Vector2(0.8, 0.7)}
const BOSS_HALLS: Array[StringName] = [&"citadel", &"grave_king", &"kennel", &"boe"]
const BOSS_THEMES: Array[String] = ["cookie", "boe", "finlay", "grave_king", "rite"]


## Another walker's stride (web/src/audio/audio02/footsteps.ts).
class Walker:
	var last := Vector3.ZERO
	var last_t := 0.0
	var travelled := 0.0
	var air_since := -1.0


var bank: Bank
var pool: Pool
var soundtrack: Soundtrack
var themes: ThemeMusic
var beds: Ambience
var voices: Voices
var volumes: Dictionary = DEFAULT_VOLUMES.duplicate()
var muted := false
var music_muted := false
## The synthesised theme the scene wants, whether or not a recording is playing over it.
var theme := &"none"

var _ambience_linked := true
var _override := ""
var _zone := ""
var _region := ""
var _indoor := false
var _boss := ""
var _combat := 0.0
var _clock := 0.0
var _duck_kind := "none"
var _fight_duck := 0.0
var _lean := Vector2.ONE
var _hall := 0.14
var _seen: Dictionary[String, bool] = {}
var _seen_order: Array[String] = []
var _walkers: Dictionary[String, Walker] = {}
var _listener: AudioListener3D
var _listening := false
var _bus: Dictionary[StringName, int] = {}
var _bus_level: Dictionary[StringName, float] = {}
var _reverbs: Array[AudioEffectReverb] = []
var _sends: Array[float] = []
var _bells: Array[StringName] = []
var _drips: Array[StringName] = []
## What was sounding when the console put the game aside, and whether it still is aside.
var _held: Array[Node] = []
var _aside := false


func _ready() -> void:
	process_mode = Node.PROCESS_MODE_ALWAYS
	for name: StringName in [&"Master", &"Music", &"Ambience", &"Effects", &"Voice", &"Interface", &"Chat"]:
		_bus[name] = AudioServer.get_bus_index(name)
		_bus_level[name] = -1.0
		assert(_bus[name] >= 0, "audio bus missing: " + name)
	for f in BELLS:
		_bells.append(StringName("bell_%d" % f))
	for f in DRIPS:
		_drips.append(StringName("cave_drip_%d" % f))
	bank = Bank.new()
	# the web's compressor lifts what it does not squeeze: give the same lift to what went through it there
	var makeup := linear_to_db(float(bank.data.makeup))
	for bus: StringName in [&"Effects", &"Ambience", &"Interface"]:
		for e in AudioServer.get_bus_effect_count(_bus[bus]):
			var effect := AudioServer.get_bus_effect(_bus[bus], e)
			if effect is AudioEffectCompressor:
				(effect as AudioEffectCompressor).gain = makeup
			elif effect is AudioEffectReverb:
				_reverbs.append(effect)
				_sends.append(0.35 if bus == &"Ambience" else 0.55)
	pool = Pool.new()
	soundtrack = Soundtrack.new()
	themes = ThemeMusic.new()
	beds = Ambience.new()
	voices = Voices.new()
	for part: Node in [pool, soundtrack, themes, beds, voices]:
		add_child(part)
	soundtrack.setup(bank.data.music, bank.there)
	themes.setup(bank.data.music)
	beds.setup(bank)
	beds.play = play
	beds.ear = ear
	beds.toward = toward
	beds.lightning.connect(lightning.emit)
	voices.ear = ear
	voices.subtitle.connect(subtitle.emit)
	_listener = AudioListener3D.new()
	add_child(_listener)
	get_tree().process_frame.connect(_let_the_mixer_finish)
	_apply_volumes()


## Quitting with sounds still playing leaves them held, which the engine reports as an error: stop them, and wait until the
## mixer has been round, which is when it lets go. It comes every few milliseconds on a console, every 93 with no screen.
func _exit_tree() -> void:
	silence()
	soundtrack.stop_all()
	themes.stop_all()
	beds.stop_all()
	pool.release()
	Fetch.tidy(true)
	for i in 2: # a device that asks for less than a step of the mixer may be served from the last one
		var from := Time.get_ticks_usec()
		while AudioServer.get_time_since_last_mix() * 1000000.0 > Time.get_ticks_usec() - from and Time.get_ticks_usec() - from < 300000:
			OS.delay_msec(2)


## The console stops the game's thread before it stops the mixer, which would play on over the home screen.
func _notification(what: int) -> void:
	if what == NOTIFICATION_APPLICATION_PAUSED:
		_put_aside()
	elif what == NOTIFICATION_APPLICATION_RESUMED:
		_take_up()


## As the web game does for a hidden page (player.ts hold(), voice.ts): music and the beds wait where they are, and a cry or
## a line half said is not finished when the player comes back.
func _put_aside() -> void:
	if _aside or beds == null:
		return
	_aside = true
	set_process(false)
	silence()
	for part: Node in [soundtrack, themes, beds]:
		for p in part.get_children():
			# not what was parked already: that keeps waiting afterwards
			if (p is AudioStreamPlayer or p is AudioStreamPlayer3D) and p.playing and not p.stream_paused:
				p.stream_paused = true
				_held.append(p)


func _take_up() -> void:
	if not _aside:
		return
	_aside = false
	for p in _held:
		p.stream_paused = false
	_held.clear()
	set_process(true)


## The engine frees what a sound was playing with a frame or two after its volume changes, trusting the mixer to be done with
## it (audio_server.cpp, _cleanup_lists). It need not be: after a long frame the next ones come close together, and the mixer
## then read what was gone and the game crashed (Windows, 0.2.76.0). So every frame waits for a step of the mixer that is
## under way, also while the game is aside.
func _let_the_mixer_finish() -> void:
	AudioServer.lock()
	AudioServer.unlock()


func _process(delta: float) -> void:
	advance(delta)


## One frame of the director; tests call it to run the clock themselves.
func advance(delta: float) -> void:
	_clock += delta
	var mode := "play"
	if _override == "title":
		mode = "title"
	elif _override == "ending":
		mode = "end"
	elif _override == "none" or (_zone == "" and _override == ""):
		mode = "loading"
	var boss := "finlay" if _boss == "rite" else _boss
	var synth := soundtrack.update(delta, mode, _indoor, boss, _combat, not music_muted and float(volumes.music) > 0.0)
	themes.update(delta, theme if synth and theme != &"none" else &"", _combat)
	beds.live = _zone != "" and mode != "loading"
	beds.theme = theme
	beds.update(delta)
	voices.update(delta)
	Fetch.tidy()
	_mix(delta)


# ---------------------------------------------------------------- short sounds

## Plays a cue. `at` (a Vector3) places it in the world; `event_id` plays a replicated event only once.
## False when it is out of earshot, too soon, unknown or found no room.
func play(cue: StringName, at: Variant = null, gain := 1.0, pitch := 1.0, event_id := "") -> bool:
	var c: Bank.Cue = bank.cues.get(cue)
	if c == null:
		push_warning("no such sound: " + String(cue))
		return false
	if event_id != "":
		if _seen.has(event_id):
			return false
		_seen[event_id] = true
		_seen_order.append(event_id)
		if _seen_order.size() > 256:
			_seen.erase(_seen_order.pop_front())
	var placed := false
	var where := Vector3.ZERO
	var scale := gain
	if at is Vector3 and c.positional:
		where = at
		var d := where.distance_to(ear())
		var near := distance_gain(d)
		if d > CULL_DISTANCE or near * gain < CULL_GAIN:
			return false
		scale *= near
		placed = true
	if _clock - c.last_at < c.rest:
		return false
	c.last_at = _clock
	var serial := pool.claim(c)
	var began := false
	for i in c.layers.size():
		var l: Bank.Layer = c.layers[i]
		var k := l.take()
		var rate := l.rate * (1.0 - l.spread * 0.5 + randf() * l.spread) * pitch
		var db := linear_to_db(maxf(l.gain * l.gains[k] * scale * (1.0 if placed else l.flat), 0.00001))
		if pool.start(serial, c, not began, l.streams[k], db, maxf(rate, 0.01), placed, where):
			began = true
	if began:
		heard.emit(cue, at if placed else null)
	return began


## Seconds since a cue was last played, by anybody.
func since(cue: StringName) -> float:
	return _clock - bank.cues[cue].last_at


func distance_gain(d: float) -> float:
	return REFERENCE / (REFERENCE + ROLLOFF * (maxf(d, REFERENCE) - REFERENCE))


## Close by, in the direction of something far off: for what carries further than a footstep (a bell, a music box). It
## is heard from the right side, and the caller says how loud it still is.
func toward(far: Vector3) -> Vector3:
	return ear() + (far - ear()).limit_length(REFERENCE)


## One footfall. Sand and snow step like dirt; `heavy` is a landing, a big beast or an armoured boss.
func step(surface: String, at: Variant = null, heavy := false, gain := 1.0) -> void:
	play(STEPS.get(surface, &"step_dirt"), at, gain * (1.4 if heavy else 1.0), 0.85 if heavy else 1.0)


## Call each frame for a walker the game does not step itself (a remote player, a villager, a beast).
func walker(id: String, at: Vector3, grounded: bool, surface: String, loudness := 1.0) -> void:
	var w: Walker = _walkers.get(id)
	if w == null:
		w = Walker.new()
		w.last = at
		w.last_t = _clock
		w.air_since = -1.0 if grounded else _clock
		_walkers[id] = w
		return
	var run_of := Vector2(at.x - w.last.x, at.z - w.last.z).length()
	var dt := maxf(0.001, _clock - w.last_t)
	w.last = at
	w.last_t = _clock
	if run_of > 4.0:
		w.travelled = 0.0
		return
	if not grounded:
		if w.air_since < 0.0:
			w.air_since = _clock
		return
	if w.air_since >= 0.0:
		var air := _clock - w.air_since
		w.air_since = -1.0
		if air >= 0.25:
			step(surface, at, false, loudness * minf(1.2, 0.7 + air * 0.5) * 1.4)
			w.travelled = 0.0
			return
	var run := clampf((run_of / dt - 1.6) / 3.9, 0.0, 1.0)
	w.travelled += run_of
	var stride := 0.8 + 0.45 * run
	if w.travelled >= stride:
		w.travelled -= stride
		if w.travelled > stride:
			w.travelled = 0.0
		step(surface, at, false, loudness * (0.7 + 0.45 * run))


func forget(id: String) -> void:
	_walkers.erase(id)


## One strike on a node or seam; `kind` is an ore, item or material name.
func mine(kind: String, at: Variant = null, gain := 1.0) -> void:
	play(GATHER.get(kind, &"gather_rock"), at, gain)


## The last blow: a tree comes down, rock or ore breaks off.
func spent(kind: String, at: Variant = null) -> void:
	play(SPENT[GATHER.get(kind, &"gather_rock")], at)


func swing(heavy: bool, at: Variant = null) -> void:
	play(&"swing_heavy" if heavy else &"swing_light", at)


## A blow landing. `soft` is the duller knock on what barely takes it.
func hit(heavy: bool, at: Variant = null, soft := false) -> void:
	if heavy:
		play(&"hit_heavy_soft" if soft else &"hit_heavy", at)
	else:
		play(&"hit_light_soft" if soft else &"hit_light", at)


## The web's bell(volume, pitch): the nearest pitch it rings, at that volume.
func bell(volume: float, hertz: float, at: Variant = null) -> void:
	var best := 0
	for i in BELLS.size():
		if absf(BELLS[i] - hertz) < absf(BELLS[best] - hertz):
			best = i
	play(_bells[best], at, volume, hertz / BELLS[best])


## Water dripping in a cave that has its own (web/src/game/world/caveAir.ts).
func cave_drip(pitch: int, at: Variant = null) -> void:
	play(_drips[maxi(DRIPS.find(pitch), 0)], at)


## A lamp of the cut lift answering from `metres` out along the line.
func lift_lamp(metres: float, at: Variant = null) -> void:
	play(&"lift_lamp", at, maxf(0.25, 1.0 - metres / 60.0), (520.0 + metres * 5.0) / 520.0)


func thunder() -> void:
	play(&"thunder")


## A creature's cry by the name its kind carries in the web game's tables ("growl", "bell", "wind", ...).
func cry(name: String, at: Variant = null) -> void:
	if name == "bell":
		bell(0.14, 196.0, at)
	else:
		play(StringName(name), at)


# ---------------------------------------------------------------- the scene

## The synthesised theme to sound: "title", "ending", "none" (loading), a theme id, or "" to follow the world.
func music(id: String) -> void:
	if id == _override:
		return
	_override = id
	_retheme()


## Fighting. `intensity` 0..1 (the web: foes near / 2, or a boss's phase / 3 + 0.2). A boss id takes the music at
## once; "rite" is Finlay's last rite.
func fight(on: bool, boss_id := "", intensity := 1.0) -> void:
	var boss := boss_id if on else ""
	_combat = clampf(intensity, 0.0, 1.0) if on else 0.0
	if boss != _boss:
		_boss = boss
		_retheme()


## Where the player is and what the sky does. `weather` is null (the land's own), a weather label ("rain", "storm",
## ...) or the sky's numbers {precip, wind, storm}. `region` names the part of a land, as the web game does.
## Cheap enough to call every frame.
func ambience(zone: String, hour: float, weather: Variant = null, indoors := false, region := "") -> void:
	if zone != _zone or region != _region:
		_zone = zone
		_region = region
		_retheme()
	_indoor = indoors
	beds.indoor = indoors
	beds.region = region
	beds.day = 1.0 if hour > 6.0 and hour < 20.0 else 0.0
	var rain := -1.0
	var wind := -1.0
	var storm := 0.0
	if weather is Dictionary:
		var sky: Dictionary = weather
		rain = float(sky.get("precip", 0.0))
		wind = float(sky.get("wind", 0.25))
		storm = float(sky.get("storm", 0.0))
	elif weather is String or weather is StringName:
		rain = 0.0
		wind = 0.25
		match String(weather):
			"overcast":
				wind = 0.4
			"rain":
				rain = 0.7
				wind = 0.5
			"snow":
				rain = 0.7
				wind = 0.35
			"storm":
				rain = 1.0
				wind = 0.95
				storm = 1.0
			"fog":
				wind = 0.1
	beds.sky_rain = rain
	beds.sky_wind = wind
	beds.sky_storm = storm


func _retheme() -> void:
	theme = _theme()


## Game.ts musicNow(), as a table of where each theme belongs.
func _theme() -> StringName:
	if _override == "none":
		return &"none"
	if _override != "":
		return StringName(_override)
	if _zone == "":
		return &"none"
	if _boss != "":
		return StringName(_boss) if BOSS_THEMES.has(_boss) else &"keep"
	match _zone:
		"over":
			match _region:
				"", "hearthfen":
					return &"hearthfen"
				"castle", "nursery":
					return &"castle"
				"kingdom":
					return &"kingdom"
			return &"forest"
		"burger":
			return &"hearthfen"
		"mine", "castle":
			return &"castle"
		"kingdom":
			return &"town" if _region == "harrenvale" or _region == "market" else &"kingdom"
	if themes.themes.has(StringName(_zone)):
		return StringName(_zone)
	# a cave plays the theme of the land it looks like
	var zones: Dictionary = bank.data.zones
	if zones.has(_zone) and themes.themes.has(StringName(zones[_zone].music)):
		return StringName(zones[_zone].music)
	return &"forest"


## How near the player is to water, 0..1.
func water(amount: float) -> void:
	beds.water = clampf(amount, 0.0, 1.0)


## Cookie's music box: how loud it is from here, how fast it runs, and where it stands if the game knows.
func box(level: float, rate := 1.0, at: Variant = null) -> void:
	beds.box_level = clampf(level, 0.0, 1.0)
	beds.box_rate = rate
	beds.box_at = at


## The hearths and campfires of the land that is loaded.
func set_fires(at: PackedVector3Array) -> void:
	beds.fires = at


func thunder_in(seconds: float) -> void:
	beds.thunder_in(seconds)


## Where the player hears from, when that is not the camera (third person: the hero's head, facing as the camera).
func listen(at: Vector3, forward: Vector3, up := Vector3.UP) -> void:
	_listener.global_transform = Transform3D(Basis.looking_at(forward, up), at)
	if not _listening:
		_listening = true
		_listener.make_current()


func ear() -> Vector3:
	if _listening:
		return _listener.global_position
	var camera := get_viewport().get_camera_3d()
	return camera.global_position if camera else Vector3.ZERO


## Which way the ears are turned.
func facing() -> Vector3:
	if _listening:
		return -_listener.global_basis.z
	var camera := get_viewport().get_camera_3d()
	return -camera.global_basis.z if camera else Vector3.FORWARD


# ---------------------------------------------------------------- speech

## Says a line by its id (voices.line_id(speaker, text)): the subtitle always, a recording only if there is one.
func say(line_id: String, at: Variant = null) -> bool:
	return voices.say(line_id, at)


## Leans the music and ambience back under speech: "talk", "boss" or "near". A recording does this by itself.
func duck(on: bool, kind := "talk") -> void:
	_duck_kind = kind if on else "none"


# ---------------------------------------------------------------- volumes

## `kind`: master, music, ambience, sfx, voice or chat; 0..1. Ambience follows effects until it is set itself.
func set_volume(kind: String, value: float) -> void:
	assert(volumes.has(kind), "no such volume: " + kind)
	volumes[kind] = clampf(value, 0.0, 1.0)
	if kind == "ambience":
		_ambience_linked = false
	if kind == "sfx" and _ambience_linked:
		volumes.ambience = volumes.sfx
	_apply_volumes()


func volume(kind: String) -> float:
	return volumes[kind]


func mute(on: bool) -> void:
	muted = on
	_apply_volumes()


func mute_music(on: bool) -> void:
	music_muted = on
	_apply_volumes()


## The web game's mix (engineBridge.ts mixLevels), bus by bus.
func _apply_volumes() -> void:
	var sfx := float(volumes.sfx)
	_set_bus(&"Master", 0.0 if muted else 0.9 * float(volumes.master))
	_set_bus(&"Music", (0.0 if music_muted else float(volumes.music)) * _lean.y)
	_set_bus(&"Ambience", 0.62 * float(volumes.ambience) * (1.0 - _fight_duck) * _lean.x)
	_set_bus(&"Effects", sfx)
	_set_bus(&"Interface", sfx)
	_set_bus(&"Voice", float(volumes.voice))
	_set_bus(&"Chat", float(volumes.chat))


func _set_bus(name: StringName, linear: float) -> void:
	if absf(linear - _bus_level[name]) < 0.0005:
		return
	_bus_level[name] = linear
	AudioServer.set_bus_volume_db(_bus[name], linear_to_db(maxf(linear, 0.00001)))


func _mix(delta: float) -> void:
	_fight_duck += (_combat * 0.4 - _fight_duck) * (1.0 - exp(-delta / 0.8))
	var kind := _duck_kind
	var speaking := voices.speaking()
	if speaking > 0:
		kind = "boss" if speaking == 2 else "talk"
	var to: Vector2 = LEAN.get(kind, Vector2.ONE)
	_lean.x += (to.x - _lean.x) * (1.0 - exp(-delta / (0.09 if to.x < _lean.x else 0.5)))
	_lean.y += (to.y - _lean.y) * (1.0 - exp(-delta / (0.09 if to.y < _lean.y else 0.5)))
	# the room: a stone hall rings, a wood a little, open ground hardly at all
	var hall := 0.14
	if BOSS_HALLS.has(theme):
		hall = 0.5
	elif _indoor:
		hall = 0.38
	elif theme == &"forest":
		hall = 0.2
	if absf(hall - _hall) > 0.001:
		_hall += (hall - _hall) * (1.0 - exp(-delta / 0.8))
		for i in _reverbs.size():
			_reverbs[i].wet = _hall * _sends[i]
	_apply_volumes()


## Stops every sound, for leaving a game.
func silence() -> void:
	pool.stop_all()
	for c: Bank.Cue in bank.cues.values():
		c.last_at = -1000.0
	voices.stop_all()
	_walkers.clear()
