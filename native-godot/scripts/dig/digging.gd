extends Node
## The ground under the whole land, in play. It opens the land when the game starts, keeps the rock round the hero drawn and
## the hero out of rock that is not there yet, and answers for a pick that may not go on. What can be dug, and by whom, is
## the rock's own business (scripts/mining).

const SUM_EVERY := 5.0 ## seconds between two looks at whether a guest's ground is the host's
const KNEE := 0.4 ## how far over the feet it must be open. A floor drawn a little higher than the feet is no trouble
const FILLED := "The ground has closed since you were last here."

var main: Main
var site: DigLand
var land: LandSite
var _holding := false
var _wait := 0.0
var _swung_at := -10000


func _ready() -> void:
	main = get_parent()
	process_physics_priority = -10 # the rock is seen to before the hero moves on it
	site = main.world.site
	var hero: VillageHero = main.player
	if not site.open(main.world):
		if site.is_below(hero.global_position):
			hero.global_position = hero.home
		main.hud.say(FILLED)
	land = site.land
	_free(hero)
	land.stream.until = func() -> bool: return land.ready_at(hero.global_position)
	hero.lowest = -DeepRock.DEPTH * DeepRock.CELL - 20.0
	hero.mined.connect(_on_mined)
	for row in OreSeam.rows():
		var s := OreSeam.make(row)
		s.position.y = land.land.height(s.position.x, s.position.z)
		site.seams.append(s)
		land.add_child(s)
	OreSeam.recall(site.seams)
	Game.entered.connect(func() -> void: OreSeam.recall(site.seams))
	hero.progress.changed.connect(_gates)
	site.swung.connect(func(_where: Vector3, _radius: float, _tier: int) -> void: _swung_at = Time.get_ticks_msec())
	Net.got.connect(_on_got)
	_gates()


## The land may have been lower where a journey was saved than it is in this version. Nobody is left shut in the ground: who
## stands in whole rock is put on top of it. Holes, caves and tunnels are open, and whoever is in one stays there.
func _free(hero: VillageHero) -> void:
	var at := hero.global_position
	if not site.in_land(at) or not land.of_land().solid_at(land.to_local(at + Vector3.UP * KNEE)):
		return
	var top := land.of_land().top_of(at.x, at.z)
	hero.global_position.y = (top if is_finite(top) else land.land.height(at.x, at.z)) + 0.1


func _physics_process(dt: float) -> void:
	var hero: VillageHero = main.player
	land.follow(hero.global_position)
	# nobody is let fall through rock that is not drawn yet
	var there := land.ready_at(hero.global_position) or _only_sunk(hero.global_position)
	if there == _holding:
		_holding = not there
		hero.set_physics_process(there)
	_wait += dt
	if _wait > SUM_EVERY:
		_wait = 0.0
		if Net.is_host() and not main.coop.friends.is_empty():
			Net.send(&"deep", land.of_land().sum)


## In ground nobody has dug, as on a slope: the land lifts them out by itself (HomeLand).
func _only_sunk(at: Vector3) -> bool:
	return not land.of_land().is_open(CaveLand.column(at.x, at.z))


## Coop looks after the copper hill, this after the ground: a guest whose ground is not the host's asks for all of it again,
## as Coop does, unless a swing of its own may still be on its way.
func _on_got(_from: int, what: StringName, data: Variant) -> void:
	if what == &"deep" and Net.is_guest() and main.coop.arrived and data is int and data != land.of_land().sum and Time.get_ticks_msec() - _swung_at > 2000:
		Net.note("our ground is not the host's: asking for it again")
		Net.send(&"ground", null)


## Our own work on the ground may still be on its way to the host.
func touched() -> void:
	_swung_at = Time.get_ticks_msec()


## The layers whose boss still stands do not give.
func _gates() -> void:
	var table: Dictionary = GameData.table("godot/mine_layers")
	var shut: Dictionary[int, String] = {}
	for i in table.needs.size():
		if table.needs[i] != null and not main.player.progress.flags.has(table.needs[i]):
			shut[i] = table.why
	land.of_land().shut = shut


## What X would do here (Main._near).
func near(here: Vector3) -> Dictionary:
	var best: OreSeam = null
	for s in site.seams:
		if s.left > 0 and here.distance_to(s.global_position) < (OreSeam.REACH if best == null else here.distance_to(best.global_position)):
			best = s
	if best == null or (main.systems.has("caves") and main.systems["caves"].is_nearer(here, best.global_position)):
		return {}
	return {"label": best.words(main.player), "act": func() -> void:
		var hero: VillageHero = main.player
		if OreSeam.pick_tier(hero) < best.tier:
			Game.say(best.refusal())
			Sound.play(&"deny")
		elif hero.reach_down():
			hero.mine_at(best.global_position + Vector3.UP, Vector3.ZERO)}


func _on_mined(r: Dictionary, where: Vector3) -> void:
	if not site.in_land(where):
		return
	var hero: VillageHero = main.player
	var held := hero.bag.equipped("main")
	if r.get("why", ""):
		Game.say(r.why)
		return
	var m: int = r.get("struck", DeepRock.STONE)
	if m == DeepRock.BEDROCK:
		Game.say(LandHolds.NO_DEEPER)
	elif not DigField.ORE.has(m) and DeepRock.bite(m, int(held.get("tier", 0))) <= 0.0: # of the hill's ores the hero says it
		Game.say("Your pick skates off the %s. It wants a better one." % GameData.ores[DeepRock.ORE[m]].get("name", DeepRock.ORE[m]).to_lower())
