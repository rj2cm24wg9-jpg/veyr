class_name VillageSound
extends Node
## What the village and its woods sound like while they are played: where the ears are, the wind and the birds, the
## forge, the music of a calm and of a fight, Cookie's music box, the bell, the knocks from below, and the pages that
## open. It stands under Main and only watches. What sounds, and how loud, is the web game's (web/src/game/Game.ts).

## Heard from the hero's head, not from the camera behind it, as in the web game.
const HEAD := Vector3(0, 1.6, 0)
## Just past the palisade.
const VILLAGE := 36.0
const TICK := 0.25
## How far a sound that carries is heard at all, metres.
const BELL_CARRIES := 110.0
const BOX_CARRIES := 40.0
## Foes that are after somebody make a fight here when they are this near, two of them a whole one; a boss does as far as
## this outside its ring.
const FIGHT_NEAR := 24.0
const BOSS_NEAR := 20.0
## The music box runs down as its owner does: whole, below two thirds, below one third. When he falls it goes slower and
## slower, and stops after so many seconds.
const BOX_RATES: Array[float] = [1.0, 0.86, 0.72]
const BOX_DIES := 4.2
## Seconds after the bell: picks, far down under the miner's table, and then not. After the first ore: three knocks
## (web: world/second-bell.ts).
const PICKS: Array[float] = [3.4, 4.3, 5.2, 6.1]
const KNOCKS: Array[float] = [1.7, 2.7, 3.7]
## The pages of The Second Bell that the web game opens to be read. The rest are only noted in the Journal.
const READ: Array[String] = ["bowl", "lunch", "hand"]
## The river runs along this line of the web's map, and is heard so far from it.
const RIVER := 82.0
const RIVER_CARRIES := 18.0
const RING := 11.0
## Seconds the game is given to sound its own reward before it is done for it.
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

var _folk: Dictionary[String, Feet] = {}
var _screen := ""
var _line := ""
var _since := TICK
var _beats: Array[String] = []
var _level := 1
var _flags := 0
var _reward_in := 0.0
## Knocks still to come: [seconds, place, loudness].
var _knocks: Array[Array] = []
## Seconds since the music box began to run down: none while its owner stands, BOX_DIES when it is still.
var _run_down := BOX_DIES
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
		if cue == &"reward":
			_reward_in = 0.0)
	if main.world:
		main.world.site.dug.connect(func(r: Dictionary, where: Vector3) -> void:
			_dug.append([r, where]))
		main.world.site.swung.connect(func(_where: Vector3, _radius: float, _tier: int) -> void:
			_dug.pop_back()) # said right after: that one was ours, which HeroSound hears
		_fires()


## The web game's fires, as high as the land is here. Where it has a hill instead of the hearth, nothing burns.
func _fires() -> void:
	var out := PackedVector3Array()
	for f: Array in GameData.table("hearthfen_anchors").fires:
		var at := main.story.places.ground(Vector2(f[0], f[2]))
		if at.y < f[1] + 3.0:
			out.append(Vector3(at.x, maxf(at.y, f[1]), at.z))
	Sound.set_fires(out)


func _exit_tree() -> void:
	for feet: Feet in _folk.values():
		Sound.forget(feet.id)
	Sound.fight(false)
	Sound.box(0.0)
	Sound.duck(false)
	Sound.set_fires([])
	Sound.water(0.0)
	Sound.ambience("", Game.hour)
	Sound.silence()


func _process(dt: float) -> void:
	Sound.listen(hero.global_position + HEAD, hero.aim())
	_pages()
	_box(dt) # it runs down in a pause too, or it would play on for as long as the pack is open
	if get_tree().paused:
		return
	_rounds()
	_since += dt
	if _since >= TICK:
		_since = 0.0
		_air()
		_fight()
		Sound.duck(_line != "") # whoever is speaking is listened to
	for k: Array in _knocks.duplicate():
		k[0] -= dt
		if k[0] <= 0.0:
			_knocks.erase(k)
			Sound.play(&"thud", k[1], k[2])
	for d in _dug:
		HeroSound.rock(d[0], d[1], main.world.site)
	_dug.clear()
	if _reward_in > 0.0 and hero.hp > 0.0: # the game's own waits for a hero who is down
		_reward_in -= dt
		if _reward_in <= 0.0:
			Sound.play(&"reward")


## The pick of a VillageHero: what came of the swing is in the result. HeroSound does the same for a Player.
func _on_mined(r: Dictionary, where: Vector3) -> void:
	if r.full > 0:
		Sound.play(&"deny")
	if r.skated and r.full == 0: # what was aimed at is too hard for this pick, though softer rock beside it may give way
		Sound.play(&"block", where, 0.5, 1.35)
	else:
		HeroSound.rock(r, where, hero.site)
	if r.got.keys().any(func(id: String) -> bool: return id != "mat_stone"): # stone falls out at every swing
		Sound.play(&"pickup")


## A page that opens is a click, and so is each thing that somebody says; closing is silent.
func _pages() -> void:
	var said: Variant = main.get(&"_lines")
	var line := str(said[0]) if said is Array and not (said as Array).is_empty() else ""
	if line != _line and line != "" or main.hud.screen != _screen and main.hud.screen != "":
		Hearing.click()
	_line = line
	_screen = main.hud.screen


## Hearthfen's people are heard walking, as friends are.
func _rounds() -> void:
	if main.story == null:
		return
	for id: String in main.story.people:
		if not _folk.has(id):
			_folk[id] = Feet.new("npc:" + id, main.world)
		_folk[id].go(main.story.people[id].global_position, true)


# ---------------------------------------------------------------- the place

func _air() -> void:
	var at := hero.global_position
	if main.world == null: # the deep, on its own
		Sound.ambience("mine", Game.hour, {"precip": 0.0, "wind": 0.0}, true)
		return
	Sound.ambience("over", Game.hour, null, _covered(at), "hearthfen" if Vector2(at.x, at.z).length() < VILLAGE else "forest")
	Sound.water(main.world.water_at(at.x, at.z) * 2.0 + (0.6 if absf(-at.x - RIVER) < RIVER_CARRIES else 0.0))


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
	if is_instance_valid(b) and b.alive() and b.state != SliceFoe.IDLE and _far(b) < _ring(b) + BOSS_NEAR:
		Sound.fight(true, b.boss_id, 0.2 + _phase(b) / 3.0)
		return
	var roused := 0
	for f: SliceFoe in get_tree().get_nodes_in_group("foes"):
		if f.boss_id == "" and f.state != SliceFoe.IDLE and _far(f) < FIGHT_NEAR:
			roused += 1
	for f in Foes.all:
		if f.state in [Foe.CHASE, Foe.TELL, Foe.ACTIVE, Foe.RECOVER, Foe.STAGGER] and f.global_position.distance_to(hero.global_position) < FIGHT_NEAR:
			roused += 1
	Sound.fight(roused > 0, "", roused / 2.0)


func _far(f: SliceFoe) -> float:
	return f.global_position.distance_to(hero.global_position)


func _ring(b: SliceFoe) -> float:
	return float(GameData.bosses[b.boss_id].r)


static func _phase(b: SliceFoe) -> int:
	return clampi(3 - floori(b.hp / b.max_hp * 3.0), 1, 3)


## It plays while Cookie stands, faintly from the wood's edge and whole in his ring, and runs down when he falls. When he
## is only taken away, with the world he stood in, it stops.
func _box(dt: float) -> void:
	var b := main.boss
	var his := is_instance_valid(b) and b.kind == "cookie"
	if his and b.alive():
		_run_down = 0.0
		_box_at = b.global_position + Vector3.UP
	elif _run_down < BOX_DIES and (his or _run_down > 0.0 or hero.progress.flags.has("cookie")): # the next boss is called at once
		_run_down += dt
	else:
		_run_down = BOX_DIES
	if _run_down >= BOX_DIES:
		Sound.box(0.0)
		return
	var far := hero.global_position.distance_to(_box_at)
	var loud := 0.9 if far < float(GameData.bosses.cookie.r) else 0.5 * clampf(1.0 - far / BOX_CARRIES, 0.0, 1.0)
	Sound.box(loud, maxf(0.25, 1.0 - 0.3 * _run_down) if _run_down > 0.0 else BOX_RATES[_phase(b) - 1], _box_at)


# ---------------------------------------------------------------- the story

func _learn() -> void:
	_beats = hero.progress.beats.duplicate()
	_level = hero.progress.level()
	_flags = hero.progress.flags.size()


func _on_progress() -> void:
	var p: Progress = hero.progress
	if p.beats.size() < _beats.size() or p.level() < _level or p.flags.size() < _flags: # a new journey
		_knocks.clear()
		_reward_in = 0.0
		_learn()
		return
	for b in p.beats:
		if _beats.has(b):
			continue
		match b:
			"bell":
				var far := hero.global_position.distance_to(main.world.bell)
				Sound.play(&"second_bell", Sound.toward(main.world.bell + Vector3(0, 3, 0)), maxf(0.0, 1.0 - far / BELL_CARRIES) ** 1.5)
				for t in PICKS:
					_knocks.append([t, main.world.wife + Vector3(-1.1, -8.0, 0), 0.35])
			"knocks":
				for t in KNOCKS:
					_knocks.append([t, hero.global_position + Vector3.DOWN * 2.0, 1.0])
			_ when READ.has(b):
				Hearing.click()
	if (p.level() > _level or p.flags.size() > _flags) and Sound.since(&"reward") > PATIENCE:
		_reward_in = PATIENCE
	_learn()

