class_name HeroSound
extends Node
## What the slice's hero sounds like: steps on what is underfoot, the swing, the dodge, the shield, a wound, the pick in
## the rock, eating, and the small refusals. It reads Player and changes nothing. (hero/hero.gd makes its own.)

const HAND := Vector3(0, 1.1, 0)
const GUARD := {"parry": &"parry", "block": &"block", "hit": &"hurt"}
## What the rock is, for Sound.mine; the deep's other ores ring like iron.
const ROCK := {DigField.STONE: "rock", DigField.COPPER: "copper", DigField.COAL: "rock"}

var hero: Player
var world: Hearthfen

var _feet: VillageSound.Feet
var _swing := 0.0
var _dodge := 0.0
var _hp := 0.0
var _held := ""
var _refused := false


func _ready() -> void:
	process_mode = Node.PROCESS_MODE_PAUSABLE
	_feet = VillageSound.Feet.new("hero", world)
	_hp = hero.hp
	_held = hero.bag.equipped("main").get("id", "")
	hero.mined.connect(_on_mined)
	hero.hurt.connect(func(_n: int, how: String) -> void:
		Sound.play(GUARD.get(how, &"hurt"), hero.global_position + HAND))
	hero.died.connect(func() -> void:
		Sound.play(&"death", hero.global_position + HAND))
	hero.said.connect(func(_text: String) -> void:
		_refused = true)
	hero.bag.changed.connect(_on_bag)


func _process(_dt: float) -> void:
	var at := hero.global_position
	# up again at once: a new swing began; gathering reaches down with the same arm, and strikes nothing
	if hero._swing > _swing and not hero._landed:
		var pick := hero.holding_pick()
		Sound.play(&"swing_heavy" if pick else &"swing_light", at + HAND + hero.forward() * 0.5, 0.6 if pick else 1.0)
	_swing = hero._swing
	if hero._dodge > _dodge:
		Sound.play(&"dodge", at)
	_dodge = hero._dodge
	if _dodge <= 0.0 and hero.hp > 0.0:
		_feet.go(at, hero.is_on_floor())
	# eaten; waking in the village fills it from nothing, and is not a meal
	if hero.hp > _hp + 0.5 and _hp > 0.0:
		Sound.play(&"pickup", at)
	_hp = hero.hp
	if _refused:
		_refused = false
		Sound.play(&"deny")


func _on_bag() -> void:
	var now: String = hero.bag.equipped("main").get("id", "")
	if now != _held:
		_held = now
		Sound.play(&"ui", null, 0.7)


func _on_mined(r: Dictionary, where: Vector3) -> void:
	var skated: bool = _refused and not r.changed
	_refused = _refused and r.changed # a full pack is still said
	if skated: # too hard for this pick
		Sound.play(&"block", where, 0.5, 1.35)
	elif rock(r, where, hero.site):
		Sound.play(&"pickup")


## A pick in the rock, ours or a friend's, rings of what it struck. True when ore came out of it.
static func rock(r: Dictionary, where: Vector3, site: DigSite) -> bool:
	var what := -1
	for m: int in r.broke:
		what = maxi(what, m)
	if what < 0 and site: # struck, and still standing
		what = site.field.material_near(site.to_local(where))
	if what == DigField.SOIL:
		Sound.step("dirt", where, true, 1.5)
		Sound.play(&"thud", where, 0.35, 1.3)
		return false
	var kind: String = ROCK.get(what, "iron") if what >= 0 else "rock"
	Sound.mine(kind, where)
	# stone falls out at every swing and is not worth a fuss
	if not r.drops.keys().any(func(id: String) -> bool: return id != "mat_stone"):
		return false
	Sound.spent(kind, where)
	return true
