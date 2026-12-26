extends Node
## The recorded music: web/src/audio/director.ts and player.ts. One track at a time (two only while crossfading); a
## track the new scene's cue also lists carries on; an interrupted one is parked and picked up where it left off if its
## cue comes back soon; a finished one is followed by a pause and then the next in the cue's list.

const Fetch := preload("fetch.gd")

const ROOT := "res://audio/"
const SETTLE := 1.5
const RESUME_WITHIN := 600.0
const CROSSFADE := 2.0
const DECKS := 3


class Track:
	var path: String
	var title: String
	var gain := 1.0
	var duration := 0.0
	## seconds it takes to die away at its end, for a recording that breaks off
	var outro := 0.0


class MusicCue:
	var id: String
	var modes: PackedStringArray
	var indoor := -1
	## -1 any, 0 no boss, 1 any boss, 2 one of `bosses`
	var boss := -1
	var bosses: PackedStringArray
	var combat_min := -1.0
	var hold := 0.0
	var gap := 0.0
	var playlist: PackedStringArray

	func matches(mode: String, indoors: bool, boss_id: String, combat: float, ignore_combat := false) -> bool:
		if not modes.is_empty() and not modes.has(mode):
			return false
		if indoor >= 0 and (indoor == 1) != indoors:
			return false
		if boss == 0 and boss_id != "":
			return false
		if boss == 1 and boss_id == "":
			return false
		if boss == 2 and not bosses.has(boss_id):
			return false
		return ignore_combat or combat_min < 0.0 or combat >= combat_min


class Deck:
	var player: AudioStreamPlayer
	var track := ""
	var playing := false
	## volume ramp, linear: from, to, seconds gone, seconds in all
	var from := 0.0
	var to := 0.0
	var at := 0.0
	var span := 0.0
	var level := 0.0
	var park_after := -1.0
	var start_at := 0.0
	var loading := false


var tracks: Dictionary[String, Track] = {}
var music_cues: Array[MusicCue] = []
var decks: Array[Deck] = []
## The cue the music belongs to now (kept through the pause between tracks), and the track sounding.
var active := ""
var track := ""
var starts: Dictionary[String, int] = {}

var _cur_cue := ""
var _parked := ""
var _parked_pos := 0.0
var _parked_at := 0.0
var _places: Dictionary[String, Vector2] = {}
var _want := ""
var _want_since := 0.0
var _gap_until := -1.0
var _next: Dictionary[String, int] = {}
var _now := 0.0
var _met_at := 0.0


## `there` answers whether a file is in the package. A cue with none of its pieces gives way to the next that fits, and
## where none does the synthesised theme plays.
func setup(table: Dictionary, there: Callable) -> void:
	var list: Dictionary = table.tracks
	for id: String in list:
		var d: Dictionary = list[id]
		if not there.call(d.file):
			continue
		var t := Track.new()
		t.path = ROOT + str(d.file)
		t.title = d.title
		t.gain = float(d.gain)
		t.duration = float(d.duration)
		t.outro = float(d.outro_fade)
		tracks[id] = t
	for d: Dictionary in table.cues:
		var c := MusicCue.new()
		var when: Dictionary = d.when
		c.id = d.id
		c.modes = PackedStringArray(when.get("modes", []))
		if when.has("indoor"):
			c.indoor = 1 if when.indoor else 0
		if when.has("boss"):
			if when.boss is bool:
				c.boss = 1 if when.boss else 0
			else:
				c.boss = 2
				c.bosses = PackedStringArray(when.boss)
		c.combat_min = float(when.get("combatMin", -1.0))
		c.hold = float(d.get("holdSec", 0.0))
		c.gap = float(d.get("gapSec", 0.0))
		c.playlist = PackedStringArray((d.playlist as Array).filter(func(id: String) -> bool: return tracks.has(id)))
		if not c.playlist.is_empty():
			music_cues.append(c)
	for i in DECKS:
		var deck := Deck.new()
		deck.player = AudioStreamPlayer.new()
		deck.player.bus = &"Music"
		add_child(deck.player)
		deck.player.finished.connect(_finished.bind(deck))
		decks.append(deck)


## Every frame. True when the synthesised theme should sound instead.
func update(delta: float, mode: String, indoors: bool, boss: String, combat: float, enabled: bool) -> bool:
	_now += delta
	_run_decks(delta)
	if not enabled:
		_park(0.4)
		_want = ""
		return true
	var cue := _pick(mode, indoors, boss, combat)
	var id := cue.id if cue else ""
	if id != _want:
		_want = id
		_want_since = _now
	# a boss takes the music at once; anything else must hold a moment, and so does battle music even where
	# no recording is playing, so that a brush with a foe does not start it
	var settle := 0.0
	if boss == "" and (track != "" or (cue != null and cue.combat_min >= 0.0)):
		settle = SETTLE
	if id != active and _now - _want_since < settle:
		return active == ""
	if cue == null:
		_park(0.6 if boss != "" else CROSSFADE)
		active = ""
		_gap_until = -1.0
		return true
	if track != "":
		if cue.playlist.has(track):
			if _cur_cue != cue.id:
				_cur_cue = cue.id
				active = cue.id
				_met_at = _now
				_next[cue.id] = (cue.playlist.find(track) + 1) % cue.playlist.size()
		else:
			_park(CROSSFADE)
			_start(cue, true)
	elif active == cue.id and _gap_until >= 0.0:
		if _now >= _gap_until:
			_start(cue, false)
	else:
		_start(cue, active != "")
	return active == ""


func _pick(mode: String, indoors: bool, boss: String, combat: float) -> MusicCue:
	for c in music_cues:
		if not c.matches(mode, indoors, boss, combat):
			# a lull in the fighting does not end the fight's music
			if not (c.hold > 0.0 and c.id == active and _now - _met_at < c.hold and c.matches(mode, indoors, boss, combat, true)):
				continue
		elif c.id == active:
			_met_at = _now
		return c
	return null


func _deck(id: String) -> Deck:
	for d in decks:
		if d.track == id:
			return d
	return null


## Seconds into a track: the deck's if it is still held, else nought.
func position(id: String) -> float:
	var d := _deck(id)
	if d == null:
		return 0.0
	return d.start_at if d.loading else d.player.get_playback_position()


func _park(fade: float) -> void:
	if track == "":
		return
	var t := track
	if _parked != "" and _parked != t:
		_places[_parked] = Vector2(maxf(_parked_pos, position(_parked)), _parked_at)
	_places.erase(t)
	_parked = t
	_parked_pos = position(t)
	_parked_at = _now
	for d in decks:
		if d.track != t and not d.playing:
			_release(d)
	var deck := _deck(t)
	if deck:
		deck.playing = false
		deck.park_after = fade
		_ramp(deck, 0.0, fade)
	track = ""
	_cur_cue = ""


func _resumable(cue: MusicCue, id: String, pos: float, at: float) -> bool:
	return cue.playlist.has(id) and _now - at <= RESUME_WITHIN and pos < tracks[id].duration - 10.0


func _start(cue: MusicCue, crossfade: bool) -> void:
	var id := ""
	var from := 0.0
	if _parked != "" and _resumable(cue, _parked, _parked_pos, _parked_at):
		id = _parked
		# the deck plays on through its fade, so it may be further along than when it was parked
		from = maxf(_parked_pos, position(_parked))
	else:
		var newest := -1.0
		for t: String in _places:
			var q := _places[t]
			if q.y > newest and _resumable(cue, t, q.x, q.y):
				id = t
				from = q.x
				newest = q.y
		if id == "":
			id = cue.playlist[_next.get(cue.id, 0) % cue.playlist.size()]
	if _parked == id:
		_parked = ""
	_places.erase(id)
	_next[cue.id] = (cue.playlist.find(id) + 1) % cue.playlist.size()
	track = id
	_cur_cue = cue.id
	active = cue.id
	_met_at = _now
	_gap_until = -1.0
	starts[id] = starts.get(id, 0) + 1
	_play(id, from, CROSSFADE if from > 0.0 or crossfade else 0.0)


func _play(id: String, from: float, fade: float) -> void:
	var d := _deck(id)
	if d == null:
		for x in decks:
			if x.track == "":
				d = x
				break
	if d == null:
		for x in decks:
			if not x.playing and (d == null or x.level < d.level):
				d = x
		_release(d)
	d.track = id
	d.playing = true
	d.park_after = -1.0
	d.start_at = from
	if d.player.stream == null:
		# a long recording is fetched on another thread and begins when it arrives
		ResourceLoader.load_threaded_request(tracks[id].path)
		d.loading = true
		d.level = 0.0
	else:
		if absf(d.player.get_playback_position() - from) > 0.5 or not d.player.playing:
			d.player.play(from)
		d.player.stream_paused = false
	_ramp(d, tracks[id].gain, fade)


func _ramp(d: Deck, to: float, seconds: float) -> void:
	d.from = d.level
	d.to = to
	d.at = 0.0
	d.span = maxf(seconds, 0.02) if seconds > 0.0 else 0.0
	if d.span == 0.0:
		d.level = to
		d.player.volume_db = linear_to_db(maxf(to, 0.00001))


func _run_decks(delta: float) -> void:
	for d in decks:
		if d.track == "":
			continue
		if d.loading:
			var state := ResourceLoader.load_threaded_get_status(tracks[d.track].path)
			if state == ResourceLoader.THREAD_LOAD_IN_PROGRESS:
				continue
			d.loading = false
			if state != ResourceLoader.THREAD_LOAD_LOADED:
				push_warning("music did not load: " + tracks[d.track].path)
				_give_up(d)
				continue
			d.player.stream = ResourceLoader.load_threaded_get(tracks[d.track].path)
			d.player.volume_db = linear_to_db(maxf(d.level, 0.00001))
			d.player.play(d.start_at)
		var left := tracks[d.track].duration - d.player.get_playback_position()
		if d.playing and d.to > 0.0 and left < tracks[d.track].outro:
			_ramp(d, 0.0, left)
		if d.at < d.span:
			d.at = minf(d.span, d.at + delta)
			d.level = lerpf(d.from, d.to, d.at / d.span)
			d.player.volume_db = linear_to_db(maxf(d.level, 0.00001))
		if d.park_after >= 0.0:
			d.park_after -= delta
			if d.park_after < 0.0:
				d.player.stream_paused = true


## A recording that will not play is not asked for again, and what comes after it takes its place (web: soundtrack/director.ts).
func _give_up(d: Deck) -> void:
	var id := d.track
	_release(d)
	for i in range(music_cues.size() - 1, -1, -1):
		var at := music_cues[i].playlist.find(id)
		if at >= 0:
			music_cues[i].playlist.remove_at(at)
			if music_cues[i].playlist.is_empty():
				music_cues.remove_at(i)
	_places.erase(id)
	if _parked == id:
		_parked = ""
	if track == id:
		track = ""
		_cur_cue = ""
		active = ""


func _finished(d: Deck) -> void:
	if d.track == "" or d.loading:
		return
	var id := d.track
	var was_current := id == track
	_release(d)
	if not was_current:
		return
	var gap := 0.0
	for c in music_cues:
		if c.id == _cur_cue:
			gap = c.gap
	track = ""
	_cur_cue = ""
	_gap_until = _now + gap


func stop_all() -> void:
	for d in decks:
		if d.track != "":
			_release(d)
	track = ""
	active = ""


## Lets a deck's recording go.
func _release(d: Deck) -> void:
	if d.loading:
		Fetch.give_up(tracks[d.track].path)
		d.loading = false
	d.player.stop()
	d.player.stream_paused = false
	d.player.stream = null
	d.track = ""
	d.playing = false
	d.park_after = -1.0
	d.level = 0.0
	d.span = 0.0
