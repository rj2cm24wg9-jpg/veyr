extends Node
## The ground under the whole land, in play. It opens the land when the game starts, keeps the rock round the hero drawn and
## the hero out of rock that is not there yet, and answers for a pick that may not go on. What can be dug, and by whom, is
## the rock's own business (scripts/mining).

const FILLED := "The ground has closed since you were last here."

var main: Main
var site: DigLand
var land: LandSite
var _holding := false


func _ready() -> void:
	main = get_parent()
	process_physics_priority = -10 # the rock is seen to before the hero moves on it
	site = main.world.site
	var hero := main.player
	if not site.open(main.world):
		if site.is_below(hero.global_position):
			hero.global_position = hero.home
		main.hud.say(FILLED)
	land = site.land
	land.stream.until = func() -> bool: return land.ready_at(hero.global_position)
	hero.lowest = -DeepRock.DEPTH * DeepRock.CELL - 20.0
	hero.mined.connect(_on_mined)
	hero.progress.changed.connect(_gates)
	_gates()


func _physics_process(_dt: float) -> void:
	var hero := main.player
	land.follow(hero.global_position)
	# nobody is let fall through rock that is not drawn yet
	var there := land.ready_at(hero.global_position)
	if there == _holding:
		_holding = not there
		hero.set_physics_process(there)


## The layers whose boss still stands do not give.
func _gates() -> void:
	var table: Dictionary = GameData.table("godot/mine_layers")
	var shut: Dictionary[int, String] = {}
	for i in table.needs.size():
		if table.needs[i] != null and not main.player.progress.flags.has(table.needs[i]):
			shut[i] = table.why
	land.of_land().shut = shut


func _on_mined(r: Dictionary, where: Vector3) -> void:
	if not site.in_land(where):
		return
	var hero := main.player
	var held := hero.bag.equipped("main")
	if r.get("why", ""):
		hero.said.emit(r.why)
		# a refusal costs nothing
		hero.stamina = minf(hero.progress.max_stamina(), hero.stamina + float(held.get("stamLight", 0.0)) * 0.5)
		return
	var m: int = r.get("struck", DeepRock.STONE)
	if m == DeepRock.BEDROCK:
		hero.said.emit(LandHolds.NO_DEEPER)
	elif not DigField.ORE.has(m) and DeepRock.bite(m, int(held.get("tier", 0))) <= 0.0: # of the hill's ores the hero says it
		hero.said.emit("Your pick skates off the %s. It wants a better one." % GameData.ores[DeepRock.ORE[m]].get("name", DeepRock.ORE[m]).to_lower())
