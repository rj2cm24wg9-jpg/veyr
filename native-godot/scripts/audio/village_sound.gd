class_name VillageSound
extends Node
## What the village and its woods sound like while they are played: where the ears are, the wind and the birds, the
## forge, the music of a calm and of a fight, Cookie's music box, the bell, the knocks from below, and the menus. It
## stands under Main and only watches.

## Heard from the hero's head, not from the camera behind it, as in the web game.
const HEAD := Vector3(0, 1.6, 0)
## The dusk stands still here: most of the birds are at it yet, and the crickets have begun.
const HOUR := 19.0
const DUSK := 0.42
## Just past the palisade.
const VILLAGE := 36.0
const TICK := 0.25
## How far a sound that carries is heard at all, metres (web: play/second-bell.ts and Game.ts).
const BELL_CARRIES := 110.0
const BOX_CARRIES := 40.0
## A fight further off than this is a friend's, and has no music here.
const FIGHT_NEAR := 45.0
## The music box runs down as its owner does: whole, below two thirds, below one third; and then it stops.
const BOX_RATES: Array[float] = [1.0, 0.86, 0.72]
const BOX_DIES := 2.5
## Seconds after the first ore: three knocks, then the bank slips (web: world/second-bell.ts).
const KNOCKS: Array[float] = [1.7, 2.7, 3.7]
const SLIP := 5.6
const RING := 11.0
## Seconds the game is given to sound its own reward or quest before it is done for it.
const PATIENCE := 0.3


## Somebody's steps, on what is underfoot where they are.
class Feet:
	var id: String
	var world: Hearthfen
	var _ground := ""
	var _looked := Vector3.INF

	func _init(p_id: String, p_world: Hearthfen) -> void:
		id = p_id
		world = p_world

	func go(at: Vector3, grounded: bool, loudness := 1.0) -> void:
		if at.distance_to(_looked) > 0.5:
			_looked = at
			_ground = VillageSound.ground(world, at)
		Sound.walker(id, at, grounded, _ground, loudness)


var main: Main
var hero: Node3D

var _screen := ""
var _since := TICK
var _beats: Array[String] = []
var _level := 1
var _flags := 0
var _due: Dictionary[StringName, float] = {}
var _knocking := -1.0
var _knock_at := Vector3.ZERO
var _box_left := 0.0
var _box_at := Vector3.ZERO
var _dug: Array[Array] = [] ## by friends, since the last frame: [result, place]


func _ready() -> void:
	process_mode = Node.PROCESS_MODE_ALWAYS
	main = get_parent()
	hero = main.player
	if hero is Player: # the deep's
		var own := HeroSound.new()
		own.hero = hero
		own.world = main.world
		add_child(own)
	else: # hero/hero.gd sounds by itself, but for the rock
		hero.mined.connect(_on_mined)
	_learn()
	hero.progress.changed.connect(_on_progress)
	Sound.heard.connect(func(cue: StringName, _at: Variant) -> void:
		_due.erase(cue))
	get_viewport().gui_focus_changed.connect(func(_c: Control) -> void:
		if main.hud.screen != "":
			Hearing.click(0.5, 1.15))
	Settings.changed.connect(_on_setting)
	if main.world:
		main.world.site.dug.connect(func(r: Dictionary, where: Vector3) -> void:
			_dug.append([r, where]))
		main.world.site.swung.connect(func(_where: Vector3, _radius: float, _tier: int) -> void:
			_dug.pop_back()) # said right after: that one was ours, which HeroSound hears
		Sound.set_fires(PackedVector3Array(GameData.table("hearthfen_anchors").fires.map(func(f: Array) -> Vector3:
			return GameData.from_web(f[0], f[2]) + Vector3(0, f[1], 0))))


func _exit_tree() -> void:
	Sound.fight(false)
	Sound.box(0.0)
	Sound.duck(false)
	Sound.set_fires([])
	Sound.ambience("", HOUR)
	Sound.silence()


func _process(dt: float) -> void:
	Sound.listen(hero.global_position + HEAD, hero.aim())
	if main.hud.screen != _screen:
		Hearing.click(1.0, 1.0 if main.hud.screen else 0.85)
		_screen = main.hud.screen
	if get_tree().paused:
		return
	_since += dt
	if _since >= TICK:
		_since = 0.0
		_air()
		_fight()
		# whoever is speaking is listened to
		var said: Variant = main.get(&"_lines")
		Sound.duck(said is Array and not (said as Array).is_empty())
	_box(dt)
	_knocks(dt)
	for d in _dug:
		HeroSound.rock(d[0], d[1], main.world.site)
	_dug.clear()
	for cue: StringName in _due.keys():
		_due[cue] -= dt
		if _due[cue] <= 0.0:
			_due.erase(cue)
			Sound.play(cue, null, 0.7 if cue == &"quest" else 1.0)


## The pick of a VillageHero, who says in the result what came of it.
func _on_mined(r: Dictionary, where: Vector3) -> void:
	if r.skated and not r.changed: # too hard for this pick
		Sound.play(&"block", where, 0.5, 1.35)
		return
	if r.full > 0:
		Sound.play(&"deny")
	if HeroSound.rock(r, where, hero.site) and r.got > 0:
		Sound.play(&"pickup")


func _on_setting(_id: String) -> void:
	if _screen == "options":
		Hearing.click(0.8)


# ---------------------------------------------------------------- the place

func _air() -> void:
	var at := hero.global_position
	if main.world == null: # the deep, on its own
		Sound.ambience("mine", HOUR, {"precip": 0.0, "wind": 0.0}, true)
		return
	# the wind gets up as the land does
	var sky := {"precip": 0.0, "wind": 0.25 + 0.5 * smoothstep(3.0, 16.0, at.y)}
	Sound.ambience("over", HOUR, sky, _covered(at), "hearthfen" if Vector2(at.x, at.z).length() < VILLAGE else "forest")
	Sound.beds.day = DUSK


## Whether rock closes over the hero's head: a tunnel shuts the wind out and rings a little.
func _covered(at: Vector3) -> bool:
	var field := main.world.site.field
	var head := Vector3i((main.world.site.to_local(at + HEAD) / DigField.CELL).round())
	for up in range(1, 8):
		if field.at(head + Vector3i.UP * up) >= DigField.SURFACE:
			return true
	return false


## What is underfoot: the hill's own rock and soil, the stones of the ring, and else what the land says.
static func ground(world: Hearthfen, at: Vector3) -> String:
	if world == null:
		return "stone"
	var site := world.site
	var p := site.to_local(at)
	var wide := site.half_width() * 2.0
	if p.x >= 0.0 and p.z >= 0.0 and p.x < wide.x and p.z < wide.y:
		var field := site.field
		var top := field.tops[roundi(p.x / DigField.CELL) + field.size.x * roundi(p.z / DigField.CELL)] * DigField.CELL
		if p.y > top - 0.5:
			return "grass"
		return "dirt" if field.material_near(p) == DigField.SOIL else "stone"
	if at.distance_to(world.ring) < RING:
		return "stone"
	return world.surface_at(at.x, at.z)


# ---------------------------------------------------------------- the fight

func _fight() -> void:
	var b := main.boss
	if is_instance_valid(b) and b.alive() and b.state != SliceFoe.IDLE and _near(b):
		Sound.fight(true, b.boss_id, 0.2 + _phase(b) / 3.0)
		return
	var roused := 0
	for f: SliceFoe in get_tree().get_nodes_in_group("foes"):
		if f.state != SliceFoe.IDLE and _near(f):
			roused += 1
	Sound.fight(roused > 0, "", roused / 2.0)


func _near(f: SliceFoe) -> bool:
	return f.global_position.distance_to(hero.global_position) < FIGHT_NEAR


static func _phase(b: SliceFoe) -> int:
	return clampi(3 - floori(b.hp / b.max_hp * 3.0), 1, 3)


## It plays while she stands, nearer and louder, and runs down when she falls.
func _box(dt: float) -> void:
	var b := main.boss
	if is_instance_valid(b) and b.kind == "cookie" and b.alive():
		_box_left = BOX_DIES
		_box_at = b.global_position + Vector3.UP
		var near := clampf(1.0 - hero.global_position.distance_to(_box_at) / BOX_CARRIES, 0.0, 1.0)
		Sound.box(near * (0.5 if b.state == SliceFoe.IDLE else 0.9), BOX_RATES[_phase(b) - 1], _box_at)
	elif _box_left > 0.0:
		_box_left -= dt
		Sound.box(0.8 if _box_left > 0.0 else 0.0, maxf(0.25, BOX_RATES[2] - 0.2 * (BOX_DIES - _box_left)), _box_at)


# ---------------------------------------------------------------- the story

func _learn() -> void:
	_beats = hero.progress.beats.duplicate()
	_level = hero.progress.level()
	_flags = hero.progress.flags.size()


func _on_progress() -> void:
	var p: Progress = hero.progress
	if p.beats.size() < _beats.size() or p.level() < _level or p.flags.size() < _flags: # a new journey
		_knocking = -1.0
		_due.clear()
		_learn()
		return
	for b in p.beats:
		if _beats.has(b):
			continue
		match b:
			"bell":
				var far := hero.global_position.distance_to(main.world.bell)
				Sound.play(&"second_bell", Sound.toward(main.world.bell + Vector3(0, 3, 0)), maxf(0.0, 1.0 - far / BELL_CARRIES) ** 1.5)
			"knocks":
				_knocking = 0.0
				_knock_at = hero.global_position + Vector3.DOWN * 2.0
			_:
				_soon(&"quest")
	if p.level() > _level or p.flags.size() > _flags:
		_soon(&"reward")
	_learn()


func _soon(cue: StringName) -> void:
	if Sound.since(cue) > PATIENCE:
		_due[cue] = PATIENCE


func _knocks(dt: float) -> void:
	if _knocking < 0.0:
		return
	var was := _knocking
	_knocking += dt
	for t in KNOCKS:
		if was < t and _knocking >= t:
			Sound.play(&"thud", Sound.toward(_knock_at))
	if _knocking >= SLIP:
		_knocking = -1.0
		Sound.play(&"spent_rock", Sound.toward(main.world.digging), 0.6)
