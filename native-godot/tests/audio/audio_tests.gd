extends Node
## The sound suite: the cue list against the web game's own code, the pool, the scene's music and the voice lines.
##   godot --headless --fixed-fps 60 --path native-godot res://tests/audio/audio_tests.tscn
## Exit code 0 only when every check held. Run it with tests/audio/run.sh for the recorded scene too.

var _checks := 0
var _failed: Array[String] = []
var _now := ""
var _web := ""


func _ready() -> void:
	_web = ProjectSettings.globalize_path("res://").path_join("../web/src").simplify_path()
	Sound.set_process(false)
	await get_tree().process_frame
	for m: Dictionary in get_script().get_script_method_list():
		if not str(m.name).begins_with("test_"):
			continue
		_now = m.name
		var bad := _failed.size()
		var had := _checks
		_reset()
		await call(m.name)
		if _checks == had:
			_failed.append(_now + ": checked nothing")
		print("%s %s (%d)" % ["ok  " if _failed.size() == bad else "FAIL", _now, _checks - had])
	for f in _failed:
		print("  ", f)
	print("RESULT %s: %d checks, %d failed" % ["PASS" if _failed.is_empty() else "FAIL", _checks, _failed.size()])
	_reset()
	get_tree().quit(0 if _failed.is_empty() else 1)


func check(ok: bool, what: String) -> void:
	_checks += 1
	if not ok:
		_failed.append("%s: %s" % [_now, what])


func same(got: Variant, want: Variant, what: String) -> void:
	check(got == want, "%s: got %s, want %s" % [what, got, want])


func _reset() -> void:
	Sound.silence()
	Sound.fight(false)
	Sound.music("")
	Sound.duck(false)
	Sound.mute_music(false)


## Runs the director's clock without waiting for it.
func _pass(seconds: float) -> void:
	for i in ceili(seconds * 30.0):
		Sound.advance(1.0 / 30.0)


func _read(path: String) -> String:
	var text := FileAccess.get_file_as_string(_web.path_join(path))
	check(text != "", "cannot read web/src/" + path)
	return text


func _sources(dir: String, out: PackedStringArray) -> void:
	for d in DirAccess.get_directories_at(_web.path_join(dir)):
		_sources(dir.path_join(d), out)
	for f in DirAccess.get_files_at(_web.path_join(dir)):
		if (f.ends_with(".ts") or f.ends_with(".tsx")) and not f.ends_with(".test.ts") and not f.ends_with(".test.tsx"):
			out.append(dir.path_join(f).trim_prefix("/"))


func _found(pattern: String, text: String, group := 1) -> PackedStringArray:
	var re := RegEx.create_from_string(pattern)
	var out := PackedStringArray()
	for m in re.search_all(text):
		out.append(m.get_string(group))
	return out


func _has_cue(id: String) -> bool:
	return Sound.bank.cues.has(StringName(id))


# ---------------------------------------------------------------- the list

## Every method of the web sound engine is either covered by cues or named as silent.
func test_every_engine_method_is_covered() -> void:
	var engine := _read("game/engine/audio.ts")
	var body := engine.substr(engine.find("export class Audio"))
	var cover: Dictionary = Sound.bank.data.coverage
	var privates := _found("(?m)^  private (?:get |readonly )?([a-zA-Z]\\w*)", body)
	var methods := _found("(?m)^  (?:async )?(?:get )?([a-zA-Z]\\w*)(?:<[^>]*>)?\\(", body)
	check(methods.size() > 40, "found the engine's methods (%d)" % methods.size())
	for m in methods:
		if m == "constructor" or privates.has(m) or (cover.silent as Array).has(m):
			continue
		check((cover.methods as Dictionary).has(m), "engine method %s() has no cue" % m)
		for id: String in (cover.methods as Dictionary).get(m, []):
			check(_has_cue(id), "cue %s of %s() is missing" % [id, m])


## Every call the game makes on the engine, by any of the names it holds it under.
func test_every_call_in_the_game_is_covered() -> void:
	var cover: Dictionary = Sound.bank.data.coverage
	# names on other things called audio or sfx (the recorded player, the sample bank)
	var others := ["connect", "every", "map", "play", "installUnlock", "preload", "reset"]
	var files := PackedStringArray()
	_sources("", files)
	check(files.size() > 100, "found the web sources (%d)" % files.size())
	var cries := {}
	for file in files:
		var text := FileAccess.get_file_as_string(_web.path_join(file))
		for name in _found("\\b(?:audio|sfx)\\??\\.([a-zA-Z]\\w*)\\??\\.?\\(", text):
			check((cover.methods as Dictionary).has(name) or (cover.silent as Array).has(name) or others.has(name), "%s calls %s(), which no cue covers" % [file, name])
		for cry in _found("\\bcry: \"(\\w+)\"", text):
			cries[cry] = true
	check(cries.size() > 5, "found the creatures' cries (%d)" % cries.size())
	for cry: String in cries:
		check(cry == "bell" or _has_cue(cry), "no cue for the cry " + cry)
		Sound.silence()
		Sound.cry(cry, Vector3.ZERO)
		check(Sound.pool.busy() > 0, "the cry is heard: " + cry)


## Sounds written out by hand (tone, hiss, bell) outside the engine.
func test_every_hand_written_sound_is_covered() -> void:
	var listed := {}
	for pair: Array in Sound.bank.data.coverage.inline:
		listed["%s|%s" % [pair[0], pair[1]]] = true
	var engine := ["game/engine/audio.ts", "game/engine/music.ts", "game/engine/riversound.ts", "game/world/seam-sound.ts"]
	var files := PackedStringArray()
	_sources("game", files)
	var lines := 0
	var re := RegEx.create_from_string("\\.(tone|hiss|bell)\\(")
	for file in files:
		if engine.has(file):
			continue
		for line in FileAccess.get_file_as_string(_web.path_join(file)).split("\n"):
			if re.search(line):
				lines += 1
				check(listed.has("%s|%s" % [file.trim_prefix("game/"), line.strip_edges()]), "a sound nobody listed: %s: %s" % [file, line.strip_edges()])
	check(lines > 30, "found the hand-written sounds (%d)" % lines)
	# the engine's own bells are part of its cues; these are the ones the game rings
	var mine := PackedStringArray()
	for file in files:
		if not engine.has(file):
			mine.append(file)
	for pitch in _found("\\.bell\\([^,()]*(?:\\([^()]*\\))?[^,()]*, (\\d+)\\)", _all_text(mine)):
		check(_has_cue("bell_" + pitch), "no bell at " + pitch)


func _all_text(files: PackedStringArray) -> String:
	var all := PackedStringArray()
	for f in files:
		all.append(FileAccess.get_file_as_string(_web.path_join(f)))
	return "\n".join(all)


## Takes, loops, tracks, themes and creek cues as the web lists them.
func test_the_web_tables_are_all_here() -> void:
	var samples := _read("audio/samples.ts")
	var table := samples.substr(samples.find("export const SFX"))
	table = table.substr(0, table.find("\n}"))
	var takes := RegEx.create_from_string("\\b(\\w+): (\\d+)")
	var sets := 0
	for m in takes.search_all(table):
		var id := m.get_string(1)
		for n in int(m.get_string(2)):
			check(ResourceLoader.exists("res://audio/sfx/%s_%d.ogg" % [id, n + 1]), "take %s_%d" % [id, n + 1])
			sets += 1
	check(sets > 70, "found the takes (%d)" % sets)
	for f in DirAccess.get_files_at(_web.path_join("../public/audio/sfx")):
		if f.ends_with(".opus"):
			check(ResourceLoader.exists("res://audio/sfx/%s.ogg" % f.get_basename()), "recording " + f)
	for f in DirAccess.get_files_at(_web.path_join("../public/audio/amb")):
		if f.ends_with(".opus"):
			check(Sound.bank.beds.has(StringName(f.get_basename())), "bed " + f)
	var tracks := 0
	for f in DirAccess.get_files_at(_web.path_join("../public/audio/music")):
		if f.ends_with(".opus"):
			check(ResourceLoader.exists("res://audio/music/%s.ogg" % f.get_basename()), "track " + f)
			tracks += 1
	same(Sound.soundtrack.tracks.size(), tracks, "tracks in the manifest")
	var music := _read("game/engine/music.ts")
	var themes := music.substr(music.find("export const THEMES"))
	themes = themes.substr(0, themes.find("\n};"))
	var ids := _found("(?m)^  (\\w+): \\{", themes)
	same(ids.size(), Sound.themes.themes.size(), "synthesised themes")
	for id in ids:
		check(Sound.themes.themes.has(StringName(id)), "theme " + id)
		if Sound.themes.themes.has(StringName(id)):
			var t = Sound.themes.themes[StringName(id)]
			check(ResourceLoader.exists(t.base) and (t.fight == "" or ResourceLoader.exists(t.fight)), "theme files of " + id)
	for cue in _found("(?m)^export type RiverCue = ([^;]+);", _read("game/engine/riversound.ts"))[0].split("|"):
		check(_has_cue("river_" + cue.strip_edges().trim_prefix("\"").trim_suffix("\"")), "creek cue " + cue)


func test_every_cue_has_sound() -> void:
	check(Sound.bank.cues.size() >= 140, "cues (%d)" % Sound.bank.cues.size())
	for id: StringName in Sound.bank.cues:
		var c = Sound.bank.cues[id]
		check(not c.layers.is_empty() and AudioServer.get_bus_index(c.bus) > 0, "cue %s has layers and a bus" % id)
		for l in c.layers:
			check(not l.streams.is_empty(), "cue %s has takes" % id)
			for s: AudioStreamOggVorbis in l.streams:
				check(s.get_length() > 0.01, "cue %s: an empty stream" % id)


func test_memory_held() -> void:
	var mb := Sound.bank.held_bytes / 1048576.0
	print("     preloaded sound: %.2f MB in %d cues and %d beds" % [mb, Sound.bank.cues.size(), Sound.bank.beds.size()])
	check(mb > 1.0 and mb < 60.0, "preloaded sound %.1f MB" % mb)


## The Xbox package goes without every recording that AUDIO_ASSET_CREDITS.md does not name as free: those wait for the owner's
## word on their licence. Whoever adds a recording must credit it there or hold it back in export_presets.cfg.
func test_the_package_goes_without_held_recordings() -> void:
	var free := _found("(?m)^\\| `audio/([\\w/-]+)` \\(\\.opus", _read("../../AUDIO_ASSET_CREDITS.md"))
	check(free.size() > 30, "found the free recordings (%d)" % free.size())
	var preset := ConfigFile.new()
	same(preset.load("res://export_presets.cfg"), OK, "the export preset")
	var out: PackedStringArray = str(preset.get_value("preset.0", "exclude_filter")).split(",")
	var held := PackedStringArray()
	var credits := FileAccess.get_file_as_string("res://audio/CREDITS.md")
	for dir in ["sfx", "music", "amb", "synth", "themes", "free"]:
		for f in DirAccess.get_files_at("res://audio/" + dir):
			if f.get_extension() != "ogg":
				continue
			var file: String = dir.path_join(f)
			var ours: bool = dir in ["synth", "themes", "free"] or (dir == "amb" and not f.begins_with("amb_"))
			if dir == "free":
				check(not _found("(?m)^\\| `(%s)` \\| .*https://.* \\| CC0 1\\.0 \\|$" % file, credits).is_empty(), file + " has its maker and page in audio/CREDITS.md")
			var waits := not ours and not free.has(file.get_basename())
			var left_out := Array(out).any(func(pattern: String) -> bool: return ("audio/" + file).matchn(pattern.strip_edges()))
			same(left_out, waits, "held back from the package: " + file)
			if waits:
				held.append(file)
	check(held.size() > 50, "found the held recordings (%d)" % held.size())
	# and the game is whole without them
	var bank := Sound.Bank.new(held)
	same(bank.cues.size(), Sound.bank.cues.size(), "cues without them")
	for id: StringName in bank.cues:
		for l in bank.cues[id].layers:
			check(not l.streams.is_empty(), "cue %s has a take without them" % id)
			for s: AudioStreamOggVorbis in l.streams:
				check(not held.has(s.resource_path.trim_prefix("res://audio/")), "cue %s plays a held recording" % id)
	var music := Sound.Soundtrack.new()
	add_child(music)
	music.setup(bank.data.music, bank.there)
	same(music.tracks.size(), 3, "free pieces of music")
	check(music.update(0.1, "title", false, "", 0.0, true), "the title plays the game's own theme")
	check(music.update(0.1, "play", true, "grave_king", 1.0, true) and music.track == "", "and the Grave King has his own, not every boss's piece")
	check(not music.update(0.1, "play", true, "cookie", 1.0, true) and music.track == "cc0_sinister_boss_appears", "which the others keep")
	music.stop_all()
	music.free()
	# what stands in is as loud as what it stands in for
	var compared := 0
	for id: StringName in bank.cues:
		for i in bank.cues[id].layers.size():
			var l: Sound.Bank.Layer = bank.cues[id].layers[i]
			var file := l.streams[0].resource_path
			if file.begins_with("res://audio/free/") or file.contains("_own_"): # the web's own synthesiser sets its own level
				var off := _heard_db(l) - _heard_db(Sound.bank.cues[id].layers[i])
				check(absf(off) < (1.0 if file.contains("/free/") else 10.0), "cue %s: %.1f dB louder than the recording" % [id, off])
				compared += 1
	check(compared >= 22, "takes that stand in (%d)" % compared)
	for id: StringName in bank.data.own_beds:
		var off := linear_to_db(_loudness(bank.beds[id], 1.0) * bank.bed_gain[id]) - linear_to_db(_loudness(Sound.bank.beds[id], 1.0) * Sound.bank.bed_gain[id])
		check(absf(off) < 10.0, "loop %s: %.1f dB louder than the recording" % [id, off]) # matched by ear (LUFS), not by this
	# free recordings stand in for the loops, by day and by night
	var level := _beds(bank, 1.0)
	for id: StringName in [&"amb_wind", &"amb_rain", &"amb_forest", &"amb_night", &"amb_water"]:
		check(bank.beds.has(id) and bank.beds[id].resource_path.begins_with("res://audio/free/"), "a free recording for %s" % id)
		check(id == &"amb_night" or level[id] > 0.03, "%s is heard: %s" % [id, level[id]])
	check(level[&"rain_noise"] == 0.0 and level[&"water_noise"] == 0.0, "and no noise over them")
	check(_beds(bank, 0.0)[&"amb_night"] > 0.03, "crickets at night")
	# and the game's own noise where there is not even that
	var none := held.duplicate()
	for id: String in bank.data.own_beds:
		none.append(bank.data.own_beds[id][0])
	level = _beds(Sound.Bank.new(none), 1.0)
	check(level[&"rain_noise"] > 0.05 and level[&"water_noise"] > 0.1, "rain and water are heard without either")


## The loudest stretch of a sound, so many seconds long, as the web game measures its takes (audio/samples.ts level).
func _loudness(s: AudioStreamOggVorbis, seconds := 0.05) -> float:
	var play := s.instantiate_playback()
	play.start()
	var x := play.mix_audio(1.0, int(minf(s.get_length(), 10.0) * AudioServer.get_mix_rate()))
	var stretch := mini(int(seconds * AudioServer.get_mix_rate()), x.size())
	var sum := 0.0
	var most := 0.0
	for i in x.size():
		sum += x[i].length_squared() / 2.0
		if i >= stretch:
			sum -= x[i - stretch].length_squared() / 2.0
		most = maxf(most, sum)
	return sqrt(most / stretch)


## How loud a layer plays, in the middle of its takes.
func _heard_db(l: Sound.Bank.Layer) -> float:
	var sum := 0.0
	for i in l.streams.size():
		sum += linear_to_db(_loudness(l.streams[i]) * l.gains[i] * l.gain)
	return sum / l.streams.size()


## How loud each loop is in a wood by the water, in the rain, after three seconds.
func _beds(bank: Sound.Bank, day: float) -> Dictionary:
	var beds := Sound.Ambience.new()
	add_child(beds)
	beds.ear = Sound.ear
	beds.setup(bank)
	beds.live = true
	beds.day = day
	beds.region = "forest"
	beds.sky_rain = 0.5
	beds.water = 1.0
	beds.play = Sound.play
	for i in 90:
		beds.update(1.0 / 30.0)
	var level := {}
	for i in beds.BEDS.size():
		level[beds.BEDS[i]] = beds.level[i]
		check(beds.level[i] == 0.0 or bank.beds.has(beds.BEDS[i]), "bed %s sounds without its recording" % beds.BEDS[i])
	beds.stop_all()
	beds.free()
	return level


# ---------------------------------------------------------------- the pool

func test_pool_limits_and_priorities() -> void:
	var limit: int = Sound.bank.cues[&"swing_light"].limit
	for i in limit + 4:
		check(Sound.play(&"swing_light", Vector3(1, 0, 0)), "swing %d" % i)
	same(Sound.pool.count(&"swing_light"), limit, "one cue is held to its limit")
	var nodes := Sound.pool.get_child_count()
	# fill the placed pool with unimportant sounds, then ask for important and unimportant ones
	for id: StringName in Sound.bank.cues:
		if Sound.bank.cues[id].pri <= 4 and Sound.bank.cues[id].positional:
			for i in Sound.bank.cues[id].limit:
				Sound.play(id, Vector3(0, 0, 1))
	for i in 40:
		Sound.play(&"step_grass", Vector3(0, 0, 1))
	for id: StringName in [&"thud", &"growl", &"block", &"parry", &"death", &"roar", &"howl", &"crit", &"bell_196", &"hurt"]:
		check(Sound.play(id, Vector3(0, 0, 2)), "an important sound finds room: " + id)
		check(Sound.pool.count(id) >= 1, "and is sounding: " + id)
	check(Sound.pool.busy() <= Sound.Pool.VOICES, "never more voices than the pool has")
	same(Sound.pool.get_child_count(), nodes, "no players are made in play")


func test_distance_and_replays() -> void:
	check(not Sound.play(&"thud", Sound.ear() + Vector3(90, 0, 0)), "out of earshot")
	check(Sound.play(&"thud", Sound.ear() + Vector3(30, 0, 0)), "within earshot")
	check(is_equal_approx(Sound.distance_gain(2.0), 1.0) and is_equal_approx(Sound.distance_gain(12.0), 2.0 / 14.0), "the web's inverse rule")
	check(Sound.play(&"thud", null, 1.0, 1.0, "node:7"), "a replicated event plays")
	check(not Sound.play(&"thud", null, 1.0, 1.0, "node:7"), "but only once")
	check(Sound.play(&"river_heron"), "the heron")
	check(not Sound.play(&"river_heron"), "rests before it calls again")


## A sound with a place loses 3 dB to each side in the middle; the web game's two-channel recordings do not, and are as loud
## there as with no place at all.
func test_a_sound_without_a_place_is_as_loud_as_one_in_front() -> void:
	for id: StringName in [&"hurt", &"ember", &"parry", &"thud", &"burn"]:
		Sound.silence()
		var n: int = Sound.bank.cues[id].layers.size()
		var l: Sound.Bank.Layer = Sound.bank.cues[id].layers[0]
		check(Sound.play(id) and Sound.play(id, Sound.ear() + Vector3(0, 0, -1)), "%s twice" % id)
		var flat: Array = Sound.pool._flat.filter(func(p: AudioStreamPlayer) -> bool: return p.playing)
		var placed: Array = Sound.pool._placed.filter(func(p: AudioStreamPlayer3D) -> bool: return p.playing)
		same([flat.size(), placed.size()], [n, n], "%s: one of each" % id)
		var a: float = flat[0].volume_db - linear_to_db(l.gains[l.streams.find(flat[0].stream)])
		var b: float = placed[0].volume_db - linear_to_db(l.gains[l.streams.find(placed[0].stream)])
		var lost := 3.01 if id != &"burn" else 0.0 # made in one channel, there too
		check(absf(b - lost - a) < 0.05, "%s: %.2f dB with no place, %.2f in front" % [id, a, b])


func test_helpers_reach_real_cues() -> void:
	var at := Vector3(1, 0, 1)
	for s in ["grass", "dirt", "stone", "wood", "sand", "snow", "water"]:
		Sound.silence()
		Sound.step(s, at)
		check(Sound.pool.busy() > 0, "step on " + s)
	for k in ["mat_wood", "mat_fibre", "iron", "copper", "flint", "stone", "mat_emberite", "veyrheart"]:
		Sound.silence()
		Sound.mine(k, at)
		check(Sound.pool.busy() > 0, "mining " + k)
		Sound.silence()
		Sound.spent(k, at)
		check(Sound.pool.busy() > 0, "spent " + k)
	Sound.silence()
	Sound.bell(0.14, 200.0, at)
	same(Sound.pool.count(&"bell_196"), 1, "the nearest bell")
	Sound.cave_drip(740, at)
	same(Sound.pool.count(&"cave_drip_740"), 1, "a drip")
	Sound.lift_lamp(30.0, at)
	Sound.hit(true, at)
	Sound.swing(false)
	check(Sound.pool.count(&"hit_heavy") == 1 and Sound.pool.count(&"swing_light") == 1, "blows")
	var tub = load("res://scripts/audio/tub_sound.gd").new()
	tub.at = at
	Sound.silence()
	var x := 0.0
	for i in 200:
		tub.roll(x, x + 0.1, 3.0, 0.7)
		x += 0.1
	tub.roll(x, x + 0.01, 0.2, 0.7)
	check(Sound.pool.count(&"tub_joint") > 0 and Sound.pool.count(&"tub_rumble") > 0 and Sound.pool.count(&"tub_brake") > 0, "the tub rolls and brakes")
	var t := 0.0
	while t < 3.2:
		tub.tip(t, t + 0.05)
		t += 0.05
	check(Sound.pool.count(&"tub_tip") == 1 and Sound.pool.count(&"tub_frame") == 1, "the tub tips and comes back")


func test_another_walker_is_heard_by_stride() -> void:
	var at := Sound.ear() + Vector3(3, 0, 0)
	var steps := 0
	for i in 90:
		_pass(1.0 / 30.0)
		at.z += 1.6 / 30.0
		var before := Sound.pool.busy()
		Sound.walker("r1", at, true, "stone")
		if Sound.pool.busy() > before:
			steps += 1
	check(steps >= 4 and steps <= 7, "4.8 m at a walk is about six strides, heard %d" % steps)
	Sound.forget("r1")


# ---------------------------------------------------------------- the scene

func test_themes_follow_the_land() -> void:
	var want := [["over", "", "hearthfen"], ["over", "castle", "castle"], ["over", "kingdom", "kingdom"], ["over", "forest", "forest"],
		["burger", "", "hearthfen"], ["mine", "", "castle"], ["castle", "", "castle"], ["kingdom", "harrenvale", "town"], ["kingdom", "", "kingdom"],
		["hunt", "", "hunt"], ["kennel", "", "kennel"], ["mire", "", "mire"], ["keep", "", "keep"], ["waste", "", "waste"], ["citadel", "", "citadel"]]
	for w: Array in want:
		Sound.ambience(w[0], 12.0, null, false, w[1])
		same(Sound.theme, StringName(w[2]), "theme of %s %s" % [w[0], w[1]])
	for zone: String in Sound.bank.data.zones:
		Sound.ambience(zone, 12.0)
		check(Sound.themes.themes.has(Sound.theme), "zone %s has a theme (%s)" % [zone, Sound.theme])
	Sound.fight(true, "bram")
	same(Sound.theme, &"keep", "a boss with no theme of its own")
	Sound.fight(true, "cookie")
	same(Sound.theme, &"cookie", "Cookie's")
	Sound.fight(false)
	Sound.music("title")
	same(Sound.theme, &"title", "the title")
	Sound.music("ending")
	same(Sound.theme, &"ending", "the ending")


func test_recorded_music_follows_the_web_director() -> void:
	var st := Sound.soundtrack
	Sound.music("title")
	_pass(0.5)
	same(st.track, "veyrmarch_chronicle", "the menu")
	Sound.music("")
	Sound.ambience("over", 12.0)
	_pass(2.0)
	same(st.active, "world", "outdoors")
	var world := st.track
	check(world == "the_forgotten_kingdom" or world == "veyrmarch_chronicle", "a travelling piece, got " + world)
	_pass(1.0)
	Sound.fight(true, "", 1.0)
	_pass(1.0)
	same(st.track, world, "a brush with a foe does not start battle music at once")
	_pass(1.0)
	same(st.track, "war_of_the_veyrmarch", "battle music")
	Sound.fight(false)
	_pass(4.0)
	same(st.active, "combat", "a lull does not end it")
	_pass(8.0)
	same(st.active, "world", "but peace does")
	same(st.track, world, "and the travelling piece is taken up again")
	Sound.fight(true, "cookie", 0.5)
	_pass(0.2)
	same(st.track, "cc0_sinister_boss_appears", "a boss takes the music at once")
	Sound.fight(true, "grave_king", 0.5)
	_pass(0.2)
	same(st.track, "the_grave_kings_awakening", "the Grave King's own")
	Sound.fight(false)
	Sound.ambience("castle", 12.0, null, true)
	_pass(3.0)
	same(st.track, "", "indoors no recording plays")
	same(Sound.themes.playing, &"castle", "and the castle's theme does")
	Sound.mute_music(true)
	Sound.ambience("over", 12.0)
	_pass(3.0)
	same(st.track, "", "muted music starts nothing")


func test_beds_by_day_night_and_weather() -> void:
	var b := Sound.beds
	Sound.ambience("over", 12.0, "clear", false, "forest")
	_pass(8.0)
	check(b.level[b.FOREST] > 0.02 and b.level[b.NIGHT] < 0.01, "birds by day")
	Sound.ambience("over", 23.0, "clear", false, "forest")
	_pass(8.0)
	check(b.level[b.NIGHT] > 0.2 and b.level[b.FOREST] < 0.01, "crickets by night")
	var calm: float = b.target[b.WIND]
	Sound.ambience("over", 23.0, "storm", false, "forest")
	_pass(8.0)
	check(b.level[b.RAIN] > 0.5 and b.target[b.WIND] > calm, "a storm rains and blows")
	Sound.ambience("over", 23.0, {"precip": 1.0, "wind": 0.9, "storm": 1.0}, true, "forest")
	_pass(8.0)
	check(absf(b.level[b.RAIN] - 0.18) < 0.03 and b.level[b.NIGHT] < 0.01, "heard from indoors")
	Sound.water(1.0)
	_pass(3.0)
	check(b.level[b.WATER] > 0.7, "the river")
	Sound.water(0.0)
	Sound.set_fires(PackedVector3Array([Sound.ear() + Vector3(3, 0, 0)]))
	_pass(0.2)
	check(b._fire[0].playing and not b._fire[1].playing, "one hearth near")
	Sound.set_fires(PackedVector3Array())
	_pass(0.2)
	check(not b._fire[0].playing, "and gone")
	Sound.fight(true, "", 1.0)
	_pass(5.0)
	var ducked := AudioServer.get_bus_volume_db(AudioServer.get_bus_index(&"Ambience"))
	Sound.fight(false)
	_pass(5.0)
	var full := AudioServer.get_bus_volume_db(AudioServer.get_bus_index(&"Ambience"))
	check(full - ducked > 4.0, "a fight pushes the ambience back (%.1f dB)" % (full - ducked))


func test_volumes() -> void:
	var amb := AudioServer.get_bus_index(&"Ambience")
	Sound.set_volume("sfx", 0.5)
	same(Sound.volume("ambience"), 0.5, "ambience follows effects until it is set")
	Sound.set_volume("ambience", 0.8)
	Sound.set_volume("sfx", 0.8)
	same(Sound.volume("ambience"), 0.8, "then keeps its own")
	_pass(3.0)
	check(absf(db_to_linear(AudioServer.get_bus_volume_db(amb)) - 0.62 * 0.8) < 0.01, "the web's ambience level")
	Sound.mute(true)
	check(AudioServer.get_bus_volume_db(0) < -80.0, "muted")
	Sound.mute(false)
	check(absf(db_to_linear(AudioServer.get_bus_volume_db(0)) - 0.9) < 0.01, "and back")


# ---------------------------------------------------------------- speech

func test_voice_lines_are_named_as_the_web_names_them() -> void:
	var v := Sound.voices
	check(v.lines.size() > 3000, "lines (%d)" % v.lines.size())
	var wrong := 0
	for id: String in v.lines:
		if v.line_id(id.get_slice("/", 0), v.lines[id][0]) != id:
			wrong += 1
	same(wrong, 0, "ids made from speaker and words")
	same(v.line_id("mara", "It’s  “done”… "), v.line_id("mara", "It's \"done\"..."), "punctuation does not change a line's name")


func test_say_raises_a_subtitle_and_pretends_nothing() -> void:
	var heard: Array = []
	var hear := func(speaker: String, text: String, seconds: float, channel: String, line_id: String) -> void:
		heard.append([speaker, text, seconds, channel, line_id])
	Sound.subtitle.connect(hear)
	var id := ""
	for k: String in Sound.voices.lines:
		if k.begins_with("mara/"):
			id = k
			break
	check(not Sound.say(id, Vector3.ZERO), "no recording, so none plays")
	check(heard.size() == 1 and heard[0][0] == "Mara" and heard[0][2] >= 1.8 and heard[0][3] == "voice", "the subtitle: %s" % [heard])
	check(not Sound.say("nobody/0000000"), "an unknown line says nothing")
	same(heard.size(), 1, "and shows nothing")
	check(not DirAccess.dir_exists_absolute("res://audio/voice"), "there are no recordings in the project")
	# a recording, when one is there: any stream stands in for it
	var real := Sound.voices.folder
	Sound.voices.folder = "res://audio"
	Sound.voices.lines["sfx/quest_1"] = ["Stand-in.", 2.0, 0]
	check(Sound.say("sfx/quest_1"), "a line with a file is played")
	for i in 200:
		await get_tree().process_frame
		Sound.advance(1.0 / 60.0)
		if Sound.voices.speaking() > 0:
			break
	same(Sound.voices.speaking(), 1, "it is being said")
	_pass(1.0)
	check(AudioServer.get_bus_volume_db(AudioServer.get_bus_index(&"Music")) < linear_to_db(0.7 * 0.5), "the music leans back")
	Sound.voices.lines.erase("sfx/quest_1")
	Sound.voices.folder = real
	Sound.subtitle.disconnect(hear)
